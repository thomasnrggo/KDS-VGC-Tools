import { aggregateCombinations, aggregateOfficialMeta, type MetaPokemon } from "./aggregateMeta";
import { RECENT_DAYS, type MetaAllDocument, type MetaFinalist } from "./metaDocument";
import type { OfficialEvent, OfficialPlayer } from "./officialTournament";

/** A saved event, official or community, as the metagame job reads it back. */
export interface SavedEvent extends OfficialEvent {
  id: string;
  startDate: string;
  endDate: string;
  community?: boolean;
}

/** The day RECENT_DAYS before the newest event: events from here on are recent. */
function recentSince(events: SavedEvent[]): string {
  const newest = events
    .map((event) => event.startDate)
    .sort()
    .at(-1)!;
  const since = new Date(`${newest}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - RECENT_DAYS);
  return since.toISOString().slice(0, 10);
}

const withoutHistory = (pokemon: MetaPokemon[]) =>
  pokemon.map((mon): MetaPokemon => ({ ...mon, history: [] }));

/** Official and community tournaments together — see MetaAllDocument. `events` oldest first, at least one. */
export function summarizeAll(
  events: SavedEvent[],
  finalistsOf: (players: OfficialPlayer[]) => MetaFinalist[],
): MetaAllDocument["all"] {
  const since = recentSince(events);
  const recentEvents = events.filter((event) => event.startDate >= since);
  const summary = aggregateOfficialMeta(events);
  const recent = aggregateOfficialMeta(recentEvents);
  return {
    tournaments: events.map(({ id, title, startDate, endDate, players, community }) => ({
      id,
      title,
      startDate,
      endDate,
      teams: players.length,
      ...(community && { community }),
      ...(startDate >= since && { finalists: finalistsOf(players) }),
    })),
    teams: summary.teams,
    topTeams: summary.topTeams,
    pokemon: withoutHistory(summary.pokemon),
    combos: aggregateCombinations(events),
    recent: {
      tournamentIds: recentEvents.map((event) => event.id),
      teams: recent.teams,
      topTeams: recent.topTeams,
      pokemon: withoutHistory(recent.pokemon),
      combos: aggregateCombinations(recentEvents),
    },
  };
}
