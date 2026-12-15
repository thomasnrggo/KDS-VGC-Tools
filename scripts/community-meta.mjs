// The metagame job's community tournaments (see update-meta.mjs): finished VGC
// events on Limitless with 50+ players, team lists and best-of-three, from its
// public API (no key; 50 requests per 5 minutes, so one every REQUEST_EVERY_MS).
// Each is fetched once and kept, anonymous, in Firestore (metaCommunityEvents/{id},
// private), apart from official ones. One that doesn't qualify is kept as a line
// saying why, so its details aren't asked for again.

import { aggregateCombinations, aggregateOfficialMeta } from "../src/lib/meta/aggregateMeta.ts";
import { summarizeAll } from "../src/lib/meta/allMeta.ts";
import { eventTitle } from "../src/lib/meta/eventTitles.ts";
import { MIN_PLAYERS, parseLimitlessEvent, skipReason } from "../src/lib/meta/limitless.ts";
import { metaAllId, metaResultsId } from "../src/lib/meta/metaDocument.ts";
import { withOfficialSpeciesNames } from "../src/lib/meta/officialTournament.ts";
import { regulationForEvent, regulationForTeams } from "../src/lib/meta/regulationPeriods.ts";

const API = "https://play.limitlesstcg.com/api/tournaments";
const USER_AGENT = "VGCBox-meta-job/1.0 (daily, finished events only)";
const REQUEST_EVERY_MS = 6500;
const REQUEST_TIMEOUT_MS = 60_000;
/** How far back events are taken from: Regulation M-C's start. */
const SINCE = "2026-09-09";
const PAGE_SIZE = 300;
/** Days after its start before an event is read: over, with its results settled. */
const SETTLED_DAYS = 2;

function daysBefore(day, days) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/** Saves the new community events (newest first, `max` at most); returns the regulations they're in. */
export async function fetchCommunityEvents({ store, today, max, sleep }) {
  const changed = new Set();
  if (max <= 0) return changed;

  let lastRequest = 0;
  async function getJson(url) {
    const wait = lastRequest + REQUEST_EVERY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    return response.json();
  }

  const seen = new Set((await store.communityEvents()).map((event) => event.id));
  const newest = daysBefore(today, SETTLED_DAYS);
  const candidates = new Map();
  for (let page = 1; ; page++) {
    const listed = await getJson(`${API}?game=VGC&limit=${PAGE_SIZE}&page=${page}`);
    for (const event of listed) {
      const day = event.date.slice(0, 10);
      if (event.players < MIN_PLAYERS || day < SINCE || day > newest) continue;
      if (!seen.has(`limitless-${event.id}`)) candidates.set(event.id, event);
    }
    if (listed.length < PAGE_SIZE || listed.at(-1).date.slice(0, 10) < SINCE) break;
  }
  console.log(`Limitless: ${candidates.size} new event(s) of ${MIN_PLAYERS}+ players to look at`);

  let saved = 0;
  for (const event of [...candidates.values()].sort((a, b) => b.date.localeCompare(a.date))) {
    if (saved >= max) break;
    const title = event.name.trim();
    const startDate = event.date.slice(0, 10);
    const id = `limitless-${event.id}`;
    if (!regulationForEvent(title, startDate)) continue;
    try {
      const reason = skipReason(await getJson(`${API}/${event.id}/details`));
      if (reason) {
        await store.saveCommunityEvent(id, { id, title, startDate, skipped: reason });
        console.log(`  ${title}: left out (${reason})`);
        continue;
      }
      const standings = await getJson(`${API}/${event.id}/standings`);
      const pairings = await getJson(`${API}/${event.id}/pairings`);
      const players = parseLimitlessEvent(standings, pairings);
      if (!players) {
        console.warn(`  ${title}: no winner yet or teams missing — left for the next run`);
        continue;
      }
      const regulationId = regulationForTeams(
        title,
        startDate,
        players.map((player) => player.team),
      );
      await store.saveCommunityEvent(id, {
        id,
        title,
        startDate,
        endDate: startDate,
        regulationId,
        community: true,
        players,
        fetchedAt: new Date().toISOString(),
      });
      saved++;
      changed.add(regulationId);
      console.log(`  ${title} (${startDate}): ${players.length} teams, ${regulationId}`);
    } catch (error) {
      console.error(`  ${title}: failed — ${error.message}`);
      process.exitCode = 1;
    }
  }
  return changed;
}

/**
 * Writes meta/{regulationId}:all — and each community event's own summary — for
 * every regulation in `changed`, or whose published events no longer match (an
 * admin excluded, included or renamed one).
 */
export async function publishAllMeta({
  store,
  changed,
  excluded,
  titles,
  finalistsOf,
  resultsOf,
  rebuild,
}) {
  const savedByRegulation = new Map();
  for (const event of await store.communityEvents()) {
    if (!event.regulationId || excluded.has(event.id)) continue;
    savedByRegulation.set(event.regulationId, [
      ...(savedByRegulation.get(event.regulationId) ?? []),
      event,
    ]);
  }
  for (const regulationId of await store.regulationIds())
    if (!savedByRegulation.has(regulationId)) savedByRegulation.set(regulationId, []);

  for (const [regulationId, community] of savedByRegulation) {
    const published = await store.publishedAll(regulationId);
    // Nothing from the community, now or before: the official summary already says it all.
    if (community.length === 0 && !published) continue;
    const line = (event) => `${event.id} ${eventTitle(event, titles)}`;
    const before = new Set(
      (published ?? [])
        .filter((event) => event.id.startsWith("limitless-"))
        .map((event) => `${event.id} ${event.title}`),
    );
    const inStep =
      published && before.size === community.length && community.every((e) => before.has(line(e)));
    if (inStep && !rebuild && !changed.has(regulationId)) continue;

    const events = [
      ...(await store.eventsFor(regulationId)),
      ...(await store.communityEventsFor(regulationId)),
    ]
      .filter((event) => !excluded.has(event.id))
      .map((event) => ({
        ...event,
        title: eventTitle(event, titles),
        players: withOfficialSpeciesNames(event.players),
      }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    if (events.length === 0) continue;
    const updatedAt = new Date().toISOString();
    const all = summarizeAll(events, finalistsOf);
    await store.saveMeta(metaAllId(regulationId), { regulationId, updatedAt, all });
    await store.saveMeta(
      metaResultsId(regulationId, "all"),
      resultsOf(regulationId, events, [all.combos, all.recent.combos]),
    );

    // Each one's own summary never changes: only new or renamed ones, unless rebuilding.
    for (const event of events.filter(
      (saved) => saved.community && (rebuild || !before.has(`${saved.id} ${saved.title}`)),
    )) {
      const { teams, topTeams, pokemon } = aggregateOfficialMeta([event], { limit: 60 });
      await store.saveTournamentMeta(regulationId, event.id, {
        regulationId,
        updatedAt,
        tournament: {
          id: event.id,
          title: event.title,
          startDate: event.startDate,
          endDate: event.endDate,
          teams: event.players.length,
          community: true,
          finalists: finalistsOf(event.players, { withRuns: true }),
        },
        teams,
        topTeams,
        pokemon: pokemon.map((mon) => ({ ...mon, history: [] })),
        combos: aggregateCombinations([event]),
      });
    }
    console.log(
      `meta/${metaAllId(regulationId)}: ${all.tournaments.length} event(s), ${all.teams} teams; ` +
        `recent ${all.recent.tournamentIds.length}: ` +
        all.recent.pokemon
          .slice(0, 5)
          .map((mon) => `${mon.species} ${(mon.usage * 100).toFixed(1)}%`)
          .join(", "),
    );
  }
}
