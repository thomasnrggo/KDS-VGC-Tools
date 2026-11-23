// The metagame job (see PLANNING.md's "Metagame data"): fetches finished
// official VGC events from pokedata.ovh, keeps an anonymized copy of each in
// Firestore (metaEvents/{id}, private), and rewrites meta/{regulationId} — the
// public summary the app reads — for every regulation that got a new event.
// Run by .github/workflows/update-meta.yml weekly, or by hand:
//
//   npm run update:meta -- --dry-run            fetch and report, write nothing
//   npm run update:meta -- --fixtures --dry-run  offline, from src/lib/meta/__fixtures__
//   npm run update:meta                          for real (needs FIREBASE_SERVICE_ACCOUNT)
//
// Options: --max-events N (default 4) caps how many new events one run fetches.
//
// pokedata.ovh is one person's site with no API terms, so this is deliberately
// gentle: finished events only, each fetched once (a finished event never
// changes), seconds apart, with a user agent saying who's asking. Only our own
// aggregates are published, never their files or any player's name.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  officialSpeciesName,
  parseOfficialEvent,
  withOfficialSpeciesNames,
} from "../src/lib/meta/officialTournament.ts";
import { eventTitle, titlesNeedRebuild } from "../src/lib/meta/eventTitles.ts";
import {
  aggregateCombinations,
  aggregateOfficialMeta,
  aggregateTeamUsage,
  fitTeamUsage,
} from "../src/lib/meta/aggregateMeta.ts";
import { RECENT_EVENTS } from "../src/lib/meta/metaDocument.ts";
import { summaryNeedsRebuild } from "../src/lib/meta/excludedEvents.ts";
import { MIN_JOIN } from "../src/lib/meta/metaImport.ts";
import { aggregateArchetypes } from "../src/lib/archetypes/aggregateArchetypes.ts";
import { DEFAULT_ARCHETYPE_SET } from "../src/lib/archetypes/defaultArchetypes.ts";
import {
  isFinished,
  isVgcEvent,
  parseEventIndex,
  regulationForDate,
} from "../src/lib/meta/pokedataIndex.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(__dirname, "../src/lib/meta/__fixtures__");

const BASE_URL = "https://www.pokedata.ovh/standings2";
const USER_AGENT =
  "VGCBox-meta-job/1.0 (weekly, finished events only; https://github.com/thomasnrggo/KDS-VGC-Tools)";
const DELAY_MS = 4000;
const REQUEST_TIMEOUT_MS = 60_000;
const DIVISION = "Masters";
/** The placings published as an event's finalists: the winner and the runner-up. */
const FINALISTS = 2;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const useFixtures = args.includes("--fixtures");
const maxEvents = Number(args[args.indexOf("--max-events") + 1]) || 4;
// Recompute every regulation's summary from the events already stored, even
// with nothing new to fetch — after a change to what the summary holds.
const rebuild = args.includes("--rebuild");
const today = new Date().toISOString().slice(0, 10);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let lastRequest = 0;
/** One request at a time, DELAY_MS apart. */
async function fetchText(url) {
  const wait = lastRequest + DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequest = Date.now();
  // A hung request fails after REQUEST_TIMEOUT_MS (body included) instead of
  // stalling the run until the workflow's own timeout; that event is retried
  // next run.
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.text();
}

const source = useFixtures
  ? {
      index: () => readFile(path.join(FIXTURES, "pokedata-index.html"), "utf8"),
      roster: async (id) =>
        id === "1000078"
          ? JSON.parse(await readFile(path.join(FIXTURES, "puebla-2026-roster.json"), "utf8"))
          : null,
      standings: async (id) =>
        id === "1000078"
          ? JSON.parse(
              await readFile(path.join(FIXTURES, "puebla-2026-masters-standings.json"), "utf8"),
            )
          : null,
    }
  : {
      index: () => fetchText(`${BASE_URL}/`),
      roster: async (id) => JSON.parse(await fetchText(`${BASE_URL}/RosterData/${id}.json`)),
      standings: async (id) =>
        JSON.parse(await fetchText(`${BASE_URL}/standings/${id}_${DIVISION}.json`)),
    };

/** Firestore through the job's service account, or an in-memory stand-in for a dry run. */
async function openStore() {
  if (dryRun) {
    const written = new Map();
    return {
      async processedIds() {
        return new Set();
      },
      async saveEvent(id, data) {
        written.set(`metaEvents/${id}`, data);
      },
      async eventsFor(regulationId) {
        return [...written.values()].filter((event) => event.regulationId === regulationId);
      },
      async regulationIds() {
        return new Set([...written.values()].map((event) => event.regulationId).filter(Boolean));
      },
      async excludedIds() {
        return new Set();
      },
      async eventTitles() {
        return {};
      },
      async imports() {
        return [];
      },
      async deleteImport() {},
      async eventIdsByRegulation() {
        return new Map();
      },
      async publishedSummary() {
        return null;
      },
      async saveMeta(regulationId, data) {
        written.set(`meta/${regulationId}`, data);
      },
      async saveTournamentMeta(regulationId, id, data) {
        written.set(`meta/${regulationId}/tournaments/${id}`, data);
      },
      async archetypesVersion() {
        return null;
      },
      async saveArchetypes(regulationId, data) {
        written.set(`meta/${regulationId}/archetypes/summary`, data);
      },
      async saveTeamUsage(regulationId, slice, data) {
        written.set(`meta/${regulationId}/teamUsage/${slice}`, data);
      },
      written,
    };
  }
  const credentials = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!credentials) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set");
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  initializeApp({ credential: cert(JSON.parse(credentials)) });
  const db = getFirestore();
  db.settings({ ignoreUndefinedProperties: true });
  return {
    async processedIds() {
      const snap = await db.collection("metaEvents").select().get();
      return new Set(snap.docs.map((doc) => doc.id));
    },
    async saveEvent(id, data) {
      await db.collection("metaEvents").doc(id).set(data);
    },
    async eventsFor(regulationId) {
      const snap = await db
        .collection("metaEvents")
        .where("regulationId", "==", regulationId)
        .get();
      return snap.docs.map((doc) => doc.data());
    },
    async regulationIds() {
      const snap = await db.collection("metaEvents").select("regulationId").get();
      return new Set(snap.docs.map((doc) => doc.get("regulationId")).filter(Boolean));
    },
    /** Events uploaded by hand at /admin/meta-events (src/lib/meta/metaImport.ts). */
    async imports() {
      const snap = await db.collection("metaImports").get();
      return snap.docs.map((doc) => doc.data());
    },
    async deleteImport(id) {
      await db.collection("metaImports").doc(id).delete();
    },
    /** The events an admin left out (/admin/meta-events — src/lib/meta/excludedEvents.ts). */
    async excludedIds() {
      const snap = await db.collection("appConfig").doc("metaExcludedEvents").get();
      return new Set(Object.keys(snap.data() ?? {}));
    },
    /** Event titles an admin renamed (/admin/meta-events — src/lib/meta/eventTitles.ts). */
    async eventTitles() {
      const snap = await db.collection("appConfig").doc("metaEventTitles").get();
      return snap.data() ?? {};
    },
    /** Every saved event's id and own title, by regulation — not the players. */
    async eventIdsByRegulation() {
      const snap = await db.collection("metaEvents").select("regulationId", "title").get();
      const byRegulation = new Map();
      for (const doc of snap.docs) {
        const regulationId = doc.get("regulationId");
        if (!regulationId) continue;
        byRegulation.set(regulationId, [
          ...(byRegulation.get(regulationId) ?? []),
          { id: doc.id, title: doc.get("title") },
        ]);
      }
      return byRegulation;
    },
    /** A regulation's published summary: its events and Pokémon names, or null without one. */
    async publishedSummary(regulationId) {
      const snap = await db.collection("meta").doc(regulationId).get();
      const tournaments = snap.get("official.tournaments");
      if (!tournaments) return null;
      return {
        tournaments: tournaments.map(({ id, title }) => ({ id, title })),
        species: (snap.get("official.pokemon") ?? []).map((mon) => mon.species),
      };
    },
    async saveMeta(regulationId, data) {
      await db.collection("meta").doc(regulationId).set(data);
    },
    async saveTournamentMeta(regulationId, id, data) {
      await db.collection("meta").doc(regulationId).collection("tournaments").doc(id).set(data);
    },
    /** The archetype definitions' version a regulation's archetype summary was built with, or null. */
    async archetypesVersion(regulationId) {
      const snap = await db
        .collection("meta")
        .doc(regulationId)
        .collection("archetypes")
        .doc("summary")
        .get();
      return snap.exists ? (snap.get("version") ?? null) : null;
    },
    async saveArchetypes(regulationId, data) {
      await db
        .collection("meta")
        .doc(regulationId)
        .collection("archetypes")
        .doc("summary")
        .set(data);
    },
    async saveTeamUsage(regulationId, slice, data) {
      await db.collection("meta").doc(regulationId).collection("teamUsage").doc(slice).set(data);
    },
  };
}

/**
 * The winner and runner-up of an event: placing, record and team sheet (open
 * team sheets are public) — never who played them, like everything published.
 */
function finalistsOf(players) {
  return players
    .filter((player) => player.placing <= FINALISTS)
    .sort((a, b) => a.placing - b.placing)
    .map(({ placing, record, team }) => ({ placing, record, team }));
}

async function main() {
  const store = await openStore();

  const indexHtml = await source.index();
  const listed = parseEventIndex(indexHtml);
  // Nothing parsed means the page changed shape: stop rather than publish nothing,
  // and say enough about what came back to fix the parser.
  if (listed.length === 0) {
    const text = indexHtml
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    console.error(
      `Index page: ${indexHtml.length} characters, ` +
        `${(indexHtml.match(/name="id"/g) ?? []).length} id fields. Starts: ${text.slice(0, 300)}`,
    );
    throw new Error("No events found in the pokedata.ovh index");
  }
  const processed = await store.processedIds();
  const changedRegulations = new Set();

  // Uploaded by hand: already parsed and anonymous (the browser did it), so
  // saved like a fetched event — under its pokedata.ovh id when it has one,
  // which also keeps the job from fetching it again.
  for (const upload of await store.imports()) {
    if (!upload.regulationId || !upload.players?.length) {
      console.warn(`  Upload ${upload.id}: no regulation or no players — left for an admin`);
      continue;
    }
    await store.saveEvent(upload.id, {
      id: upload.id,
      title: upload.title,
      startDate: upload.startDate,
      endDate: upload.endDate,
      regulationId: upload.regulationId,
      division: upload.division,
      players: upload.players,
      fetchedAt: new Date().toISOString(),
      uploadedBy: upload.uploadedBy,
    });
    await store.deleteImport(upload.id);
    processed.add(upload.id);
    changedRegulations.add(upload.regulationId);
    console.log(
      `  ${upload.title}: uploaded by ${upload.uploadedBy}, ${upload.players.length} teams`,
    );
  }

  const pending = listed
    .filter((event) => isVgcEvent(event) && isFinished(event, today))
    .filter((event) => regulationForDate(event.startDate) && !processed.has(event.id))
    // Newest first, so the current regulation fills in before older ones backfill.
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .slice(0, maxEvents);
  console.log(
    `Index: ${listed.length} events, ${pending.length} new finished VGC event(s) to fetch` +
      (pending.length ? `: ${pending.map((event) => event.title).join("; ")}` : ""),
  );

  for (const event of pending) {
    try {
      const roster = await source.roster(event.id);
      const standings = await source.standings(event.id);
      if (!roster || !standings) {
        console.warn(`  ${event.title}: no data, skipped`);
        continue;
      }
      // The index pairs titles and ids by position: make sure this is the event we meant.
      if (standings.tournament?.title?.trim() !== event.title) {
        console.warn(
          `  ${event.title}: the standings say "${standings.tournament?.title}", skipped`,
        );
        continue;
      }
      const parsed = parseOfficialEvent(roster, standings);
      const { sheets, standings: ranked, matched } = parsed.join;
      // Only a good join counts as done: anything less is left for the next run,
      // with counts (never names) saying what the files held.
      if (matched === 0 || matched < MIN_JOIN * Math.min(sheets, ranked)) {
        const divisions = {};
        for (const entry of roster) divisions[entry.d] = (divisions[entry.d] ?? 0) + 1;
        const withSheets = roster.filter((entry) => entry.tl?.length > 0).length;
        console.warn(
          `  ${event.title}: only ${matched} of ${ranked} standings players matched ` +
            `${sheets} team sheets — skipped. Roster: ${roster.length} entries ` +
            `${JSON.stringify(divisions)}, ${withSheets} with a team; standings division ` +
            `"${standings.standings?.division}", ${ranked} players.`,
        );
        continue;
      }
      const regulationId = regulationForDate(event.startDate);
      await store.saveEvent(event.id, {
        id: event.id,
        title: event.title,
        startDate: event.startDate,
        endDate: event.endDate,
        regulationId,
        division: parsed.division,
        players: parsed.players,
        fetchedAt: new Date().toISOString(),
      });
      changedRegulations.add(regulationId);
      console.log(
        `  ${event.title}: ${matched} ${parsed.division} teams (${ranked} in the standings)`,
      );
    } catch (error) {
      // Left unprocessed, so the next run tries it again.
      console.error(`  ${event.title}: failed — ${error.message}`);
    }
  }

  if (rebuild)
    for (const regulationId of await store.regulationIds()) changedRegulations.add(regulationId);

  // An admin excluded or included an event since a summary was written: rebuild
  // it, even with nothing new to fetch.
  const excluded = await store.excludedIds();
  const titles = await store.eventTitles();
  for (const [regulationId, saved] of await store.eventIdsByRegulation()) {
    const summary = await store.publishedSummary(regulationId);
    const summaryIds = summary?.tournaments.map((event) => event.id) ?? null;
    const included = saved.map((event) => event.id).filter((id) => !excluded.has(id));
    if (summaryIds && summaryNeedsRebuild(summaryIds, included)) {
      console.log(`meta/${regulationId}: exclusions changed — rebuilding`);
      changedRegulations.add(regulationId);
    }
    // An admin renamed an event (or undid it): publish the new title.
    const savedTitles = new Map(saved.map((event) => [event.id, event.title]));
    if (summary && titlesNeedRebuild(summary.tournaments, savedTitles, titles)) {
      console.log(`meta/${regulationId}: event titles changed — rebuilding`);
      changedRegulations.add(regulationId);
    }
    // A Pokémon published under a name the app doesn't use ("Basculegion (Male)",
    // from an upload saved before the naming fix): count it under its own name.
    const misnamed = (summary?.species ?? []).filter((name) => officialSpeciesName(name) !== name);
    if (misnamed.length) {
      console.log(`meta/${regulationId}: renaming ${misnamed.join(", ")} — rebuilding`);
      changedRegulations.add(regulationId);
    }
    // The archetype definitions changed (docs/archetypes.md): reclassify every team.
    const archetypesVersion = await store.archetypesVersion(regulationId);
    if (summaryIds && archetypesVersion !== DEFAULT_ARCHETYPE_SET.version) {
      console.log(
        `meta/${regulationId}: archetype definitions v${DEFAULT_ARCHETYPE_SET.version} ` +
          `(summary has ${archetypesVersion ?? "none"}) — rebuilding`,
      );
      changedRegulations.add(regulationId);
    }
  }

  for (const regulationId of changedRegulations) {
    // Oldest first: each Pokémon's per-event history follows this order.
    // Without the events an admin excluded (their saved copies stay, so
    // including one again needs no re-fetch).
    // Each event under the title an admin gave it, and every Pokémon under the
    // app's name for it (an older upload may have saved the game's own).
    const events = (await store.eventsFor(regulationId))
      .filter((event) => !excluded.has(event.id))
      .map((event) => ({
        ...event,
        title: eventTitle(event, titles),
        players: withOfficialSpeciesNames(event.players),
      }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    const summary = aggregateOfficialMeta(events);
    if (summary.teams === 0) {
      console.warn(`meta/${regulationId}: no teams — left as it was`);
      continue;
    }
    // The newest few events: the metagame as it is now, not as it was at the
    // start of the regulation.
    const recentEvents = events.slice(-RECENT_EVENTS);
    const recent = aggregateOfficialMeta(recentEvents);
    await store.saveMeta(regulationId, {
      regulationId,
      updatedAt: new Date().toISOString(),
      official: {
        source: "pokedata.ovh (RK9 team lists)",
        division: DIVISION,
        // Named apart from the summary's own fields: an `events` list here would
        // be overwritten by the summary's `events` count.
        tournaments: events.map(({ id, title, startDate, endDate, players }) => ({
          id,
          title,
          startDate,
          endDate,
          teams: players.length,
          finalists: finalistsOf(players),
        })),
        teams: summary.teams,
        topTeams: summary.topTeams,
        pokemon: summary.pokemon,
        combos: aggregateCombinations(events),
        recent: {
          tournamentIds: recentEvents.map((event) => event.id),
          teams: recent.teams,
          topTeams: recent.topTeams,
          combos: aggregateCombinations(recentEvents),
          // Histories come from the whole regulation's list; leave them off here.
          pokemon: recent.pokemon.map((mon) => {
            const copy = { ...mon };
            delete copy.history;
            return copy;
          }),
        },
      },
    });
    // Each event on its own, for the page's tournament chips — separate documents,
    // since all of them in the summary would outgrow Firestore's 1MB limit.
    for (const event of events) {
      const single = aggregateOfficialMeta([event], { limit: 60 });
      await store.saveTournamentMeta(regulationId, event.id, {
        regulationId,
        updatedAt: new Date().toISOString(),
        tournament: {
          id: event.id,
          title: event.title,
          startDate: event.startDate,
          endDate: event.endDate,
          teams: event.players.length,
          finalists: finalistsOf(event.players),
        },
        teams: single.teams,
        topTeams: single.topTeams,
        pokemon: single.pokemon.map((mon) => {
          const copy = { ...mon };
          delete copy.history;
          return copy;
        }),
        combos: aggregateCombinations([event]),
      });
    }
    // Every full team's usage (by species, counts only) for /admin/default-teams —
    // their own documents (one per slice, trimmed to fit Firestore's 1MB), so the
    // Metagame pages don't download them.
    for (const [slice, sliceEvents] of [
      ["all", events],
      ["recent", recentEvents],
    ]) {
      const usage = fitTeamUsage(aggregateTeamUsage(sliceEvents));
      if (usage.minTeams > 1) {
        console.log(`  team usage (${slice}): kept teams brought ${usage.minTeams}+ times to fit`);
      }
      await store.saveTeamUsage(regulationId, slice, {
        regulationId,
        updatedAt: new Date().toISOString(),
        ...usage,
      });
    }
    // Archetypes: every team classified only to be counted — totals per label and
    // label vs label results, never a team (src/lib/archetypes/aggregateArchetypes.ts).
    // Its own document: ~150KB, read only by the team page.
    const archetypes = aggregateArchetypes(events, DEFAULT_ARCHETYPE_SET, regulationId);
    await store.saveArchetypes(regulationId, {
      regulationId,
      updatedAt: new Date().toISOString(),
      tournamentIds: events.map((event) => event.id),
      ...archetypes,
    });
    const top = recent.pokemon
      .slice(0, 5)
      .map((mon) => `${mon.species} ${(mon.usage * 100).toFixed(1)}%`)
      .join(", ");
    console.log(
      `meta/${regulationId}: ${summary.events} event(s), ${summary.teams} teams; ` +
        `recent ${recent.events}: ${top}; ${archetypes.labels.length} archetype labels, ` +
        `${archetypes.matchups.length} pairings`,
    );
  }

  if (dryRun && store.written) {
    const meta = [...store.written.entries()].filter(([key]) => key.startsWith("meta/"));
    for (const [key, value] of meta) {
      if (key.includes("/tournaments/")) {
        console.log(
          `(dry run) ${key}: ${(JSON.stringify(value).length / 1024).toFixed(0)} KB — ` +
            `${value.teams} teams, ${value.pokemon.length} Pokémon`,
        );
        continue;
      }
      if (key.endsWith("/archetypes/summary")) {
        const [first, second] = value.labels;
        console.log(
          `(dry run) ${key}: ${(JSON.stringify(value).length / 1024).toFixed(0)} KB — ` +
            `v${value.version}, ${value.teams} teams, ${value.labels.length} labels, ` +
            `${value.matchups.length} pairings; most common: ${first?.key} (${first?.teams}), ` +
            `${second?.key} (${second?.teams})`,
        );
        continue;
      }
      const { official } = value;
      console.log(
        `(dry run) ${key}: ${(JSON.stringify(value).length / 1024).toFixed(0)} KB — ` +
          `${official.tournaments.length} tournament(s), ${official.teams} teams ` +
          `(${official.topTeams} in the top 32), ${official.pokemon.length} Pokémon; ` +
          `recent: ${official.recent.tournamentIds.length} tournament(s), ${official.recent.teams} teams; ` +
          `top team: ${official.combos.teams[0]?.species.join("/")} (${official.combos.teams[0]?.teams})`,
      );
    }
  }
}

// Exit explicitly, so nothing left open (sockets, the Firestore client) keeps the run alive.
main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
