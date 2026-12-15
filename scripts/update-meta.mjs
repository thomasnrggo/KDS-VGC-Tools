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
// Options: --max-events N (default 4) caps how many new official events one run
// fetches, --max-community N (default 40) how many new community ones;
// --skip-official leaves pokedata.ovh alone (the daily runs, for the community events).
//
// --out <folder> saves a dry run's public documents there as JSON, to look at.
//
// Community tournaments (Limitless's public API — scripts/community-meta.mjs) are
// kept apart: their own collection, and only in meta/{regulationId}:all, the
// Metagame page's "All tournaments".
//
// pokedata.ovh is one person's site with no API terms, so this is deliberately
// gentle: finished events only, each fetched once (a finished event never
// changes), seconds apart, with a user agent saying who's asking. Only our own
// aggregates are published, never their files or any player's name.

import { mkdir, readFile, writeFile } from "node:fs/promises";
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
import { packPlayers, unpackPlayers } from "../src/lib/meta/packPlayers.ts";
import { MIN_JOIN } from "../src/lib/meta/metaImport.ts";
import { aggregateArchetypes } from "../src/lib/archetypes/aggregateArchetypes.ts";
import { DEFAULT_ARCHETYPE_SET } from "../src/lib/archetypes/defaultArchetypes.ts";
import { isFinished, isVgcEvent, parseEventIndex } from "../src/lib/meta/pokedataIndex.ts";
import { regulationForEvent, regulationForTeams } from "../src/lib/meta/regulationPeriods.ts";
import { metaAllId, metaResultsId } from "../src/lib/meta/metaDocument.ts";
import { aggregateTeamResults, runOf, teamKey } from "../src/lib/meta/teamResults.ts";
import { fetchCommunityEvents, publishAllMeta } from "./community-meta.mjs";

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
const skipOfficial = args.includes("--skip-official");
const maxCommunity = args.includes("--max-community")
  ? Number(args[args.indexOf("--max-community") + 1])
  : 40;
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
        return [...written.entries()]
          .filter(([key]) => key.startsWith("metaEvents/"))
          .map(([, event]) => event)
          .filter((event) => event.regulationId === regulationId);
      },
      async regulationIds() {
        return new Set(
          [...written.entries()]
            .filter(([key]) => key.startsWith("metaEvents/"))
            .map(([, event]) => event.regulationId)
            .filter(Boolean),
        );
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
      async savedEvents() {
        return [];
      },
      async moveEvent() {},
      async communityEvents() {
        return [...written.entries()]
          .filter(([key]) => key.startsWith("metaCommunityEvents/"))
          .map(([, { id, title, regulationId }]) => ({ id, title, regulationId }));
      },
      async saveCommunityEvent(id, data) {
        written.set(`metaCommunityEvents/${id}`, data);
      },
      async communityEventsFor(regulationId) {
        return [...written.entries()]
          .filter(([key]) => key.startsWith("metaCommunityEvents/"))
          .map(([, event]) => event)
          .filter((event) => event.regulationId === regulationId);
      },
      async publishedAll() {
        return null;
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
      await db.collection("metaEvents").doc(id).set(packPlayers(data));
    },
    async eventsFor(regulationId) {
      const snap = await db
        .collection("metaEvents")
        .where("regulationId", "==", regulationId)
        .get();
      return snap.docs.map((doc) => unpackPlayers(doc.data()));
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
    /** Every saved official event without its players. */
    async savedEvents() {
      const snap = await db
        .collection("metaEvents")
        .select("title", "startDate", "regulationId", "uploadedBy")
        .get();
      return snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
    },
    async eventPlayers(id) {
      const doc = await db.collection("metaEvents").doc(id).get();
      return unpackPlayers(doc.data() ?? {}).players ?? [];
    },
    /** Files a saved event under another regulation; its summary under the old one goes. */
    async moveEvent(id, from, to) {
      await db.collection("metaEvents").doc(id).update({ regulationId: to });
      if (from) await db.collection("meta").doc(from).collection("tournaments").doc(id).delete();
    },
    /** Every community event seen — skipped ones too, with no regulation — without its players. */
    async communityEvents() {
      const snap = await db.collection("metaCommunityEvents").select("title", "regulationId").get();
      return snap.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
    },
    async saveCommunityEvent(id, data) {
      await db.collection("metaCommunityEvents").doc(id).set(packPlayers(data));
    },
    async communityEventsFor(regulationId) {
      const snap = await db
        .collection("metaCommunityEvents")
        .where("regulationId", "==", regulationId)
        .get();
      return snap.docs.map((doc) => unpackPlayers(doc.data()));
    },
    /** The events the published "all tournaments" summary counts, or null without one. */
    async publishedAll(regulationId) {
      const snap = await db.collection("meta").doc(metaAllId(regulationId)).get();
      return snap.get("all.tournaments")?.map(({ id, title }) => ({ id, title })) ?? null;
    },
  };
}

/**
 * The winner and runner-up of an event: placing, record and team sheet (open
 * team sheets are public) — never who played them, like everything published.
 * `withRuns`: also each one's rounds, for an event's own document.
 */
function finalistsOf(players, { withRuns = false } = {}) {
  return players
    .filter((player) => player.placing <= FINALISTS)
    .sort((a, b) => a.placing - b.placing)
    .map((player) => ({
      placing: player.placing,
      record: player.record,
      team: player.team,
      ...(withRuns && { rounds: runOf(player, players) }),
    }));
}

/** How the common teams did: those the summaries list (`combos`), then the next most common. */
function resultsOf(regulationId, events, combos) {
  const listed = combos.flatMap(({ teams }) => teams.map((team) => teamKey(team.species)));
  return {
    regulationId,
    updatedAt: new Date().toISOString(),
    teams: aggregateTeamResults(events, listed),
  };
}

/** Every event in pokedata.ovh's index. */
async function listOfficialEvents() {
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
  return listed;
}

async function main() {
  const store = await openStore();

  const listed = skipOfficial ? [] : await listOfficialEvents();
  const processed = await store.processedIds();
  const changedRegulations = new Set();

  // Saved under another regulation than their title and date say (M-D's first
  // events, filed under M-C before its dates were known): moved, and both
  // rebuilt. Not uploads, whose regulation an admin picked.
  for (const event of await store.savedEvents()) {
    const expected = regulationForEvent(event.title, event.startDate);
    if (event.uploadedBy || !expected || expected === event.regulationId) continue;
    // Its teams have the last word (regulationForTeams), read only when there's a doubt.
    const regulationId = regulationForTeams(
      event.title,
      event.startDate,
      (await store.eventPlayers(event.id)).map((player) => player.team),
    );
    if (regulationId === event.regulationId) continue;
    await store.moveEvent(event.id, event.regulationId, regulationId);
    if (event.regulationId) changedRegulations.add(event.regulationId);
    changedRegulations.add(regulationId);
    console.log(`  ${event.title}: moved from ${event.regulationId} to ${regulationId}`);
  }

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
    .filter((event) => regulationForEvent(event.title, event.startDate) && !processed.has(event.id))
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
      const regulationId = regulationForTeams(
        event.title,
        event.startDate,
        parsed.players.map((player) => player.team),
      );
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
      // Left unprocessed, so the next run tries it again — and this one shows as
      // failed, or a missing event goes unnoticed.
      console.error(`  ${event.title}: failed — ${error.message}`);
      process.exitCode = 1;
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
    const combos = aggregateCombinations(events);
    const recentCombos = aggregateCombinations(recentEvents);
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
        combos,
        recent: {
          tournamentIds: recentEvents.map((event) => event.id),
          teams: recent.teams,
          topTeams: recent.topTeams,
          combos: recentCombos,
          // Histories come from the whole regulation's list; leave them off here.
          pokemon: recent.pokemon.map((mon) => {
            const copy = { ...mon };
            delete copy.history;
            return copy;
          }),
        },
      },
    });
    await store.saveMeta(
      metaResultsId(regulationId, "official"),
      resultsOf(regulationId, events, [combos, recentCombos]),
    );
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
          finalists: finalistsOf(event.players, { withRuns: true }),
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

  // After the official summaries, so a Limitless problem never costs those.
  if (!useFixtures) {
    try {
      const changed = await fetchCommunityEvents({ store, today, max: maxCommunity, sleep });
      await publishAllMeta({
        store,
        changed: new Set([...changed, ...changedRegulations]),
        excluded,
        titles,
        finalistsOf,
        resultsOf,
        rebuild,
      });
    } catch (error) {
      console.error(`Community events: failed — ${error.message}`);
      process.exitCode = 1;
    }
  }

  if (dryRun && store.written) {
    const meta = [...store.written.entries()].filter(([key]) => key.startsWith("meta/"));
    const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
    if (out) await mkdir(out, { recursive: true });
    for (const [key, value] of meta) {
      if (out)
        await writeFile(path.join(out, `${key.replaceAll("/", "_")}.json`), JSON.stringify(value));
      if (key.includes("/teamUsage/")) continue;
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
      if (key.endsWith(":results")) {
        const [first] = value.teams;
        console.log(
          `(dry run) ${key}: ${(JSON.stringify(value).length / 1024).toFixed(0)} KB — ` +
            `${value.teams.length} teams; ${first?.key}: ${first?.won}-${first?.lost}`,
        );
        continue;
      }
      if (value.all) {
        const { all } = value;
        console.log(
          `(dry run) ${key}: ${(JSON.stringify(value).length / 1024).toFixed(0)} KB — ` +
            `${all.tournaments.length} tournament(s), ${all.teams} teams; ` +
            `recent: ${all.recent.tournamentIds.length} tournament(s), ${all.recent.teams} teams`,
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
  () => process.exit(process.exitCode ?? 0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
