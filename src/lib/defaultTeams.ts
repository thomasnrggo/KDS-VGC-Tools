import { parseTeam } from "./parseTeam";
import { parseTeamFolder } from "./teamFolder";
import { formatTeamPaste } from "./formatPokemonPaste";
import { stripMegaSuffix } from "./species/megaForm";
import { normalizeSpeciesKey } from "./species/normalize";
import { comboSets } from "./threats/metaTeamMatchups";
import type { MetaDocument, MetaTournament } from "./meta/metaDocument";
import type { MetaTeam, TeamUsageEntry, TeamUsageSlice } from "./meta/aggregateMeta";
import type { MetaSpreads } from "./meta/metaSpreads";
import type { ParsedPokemon } from "@/types";

/**
 * A season's default opponent set (Season.rawPaste — a Showdown team-folder
 * export the Matchup Planner's "Load default set" imports), one team at a
 * time, for /admin/default-teams: listing it, matching it against the
 * metagame's common teams, and adding or removing a team.
 */

export interface DefaultTeam {
  label: string;
  /** The team's own block, its `=== … ===` header line included. */
  rawPaste: string;
  pokemon: ParsedPokemon[];
  /** Its Pokémon by species (a Mega as its base species), for matching — see teamSpeciesKey. */
  key: string;
}

/** A team's Pokémon as one key: base species (a Mega counts as its species, as in the metagame's common teams), normalized and sorted. */
export function teamSpeciesKey(species: string[]): string {
  return species
    .map((name) => normalizeSpeciesKey(stripMegaSuffix(name)))
    .sort()
    .join("|");
}

/** The default set's teams, in order. */
export function defaultTeams(rawPaste: string): DefaultTeam[] {
  return parseTeamFolder(rawPaste).map((entry) => {
    const pokemon = parseTeam(entry.rawPaste);
    return {
      label: entry.label,
      rawPaste: entry.rawPaste,
      pokemon,
      key: teamSpeciesKey(pokemon.map((mon) => mon.species)),
    };
  });
}

/** The format tag of the set's first header ("gen9championsvgc2026regmc"), so an added team matches the rest; none if they have none. */
export function folderFormat(rawPaste: string): string | undefined {
  return rawPaste.match(/^===\s*\[([^\]]+)\]/m)?.[1];
}

/** The set rebuilt from its teams' blocks. */
function joinTeams(teams: { rawPaste: string }[]): string {
  return teams.map((team) => team.rawPaste.trim()).join("\n\n");
}

/** The set without the team at `index`. */
export function withoutDefaultTeam(rawPaste: string, index: number): string {
  return joinTeams(defaultTeams(rawPaste).filter((_, position) => position !== index));
}

/** The set with a team added at the end, under its own header (in the set's format). */
export function withDefaultTeam(rawPaste: string, label: string, pokemon: ParsedPokemon[]): string {
  const format = folderFormat(rawPaste);
  // "/" would split the name in Showdown's folder title (see parseTeamFolder's shortLabel).
  const name = label.replace(/\//g, "-").trim();
  const header = format ? `=== [${format}] ${name} ===` : `=== ${name} ===`;
  return joinTeams([
    ...defaultTeams(rawPaste),
    { rawPaste: `${header}\n\n${formatTeamPaste(pokemon)}` },
  ]);
}

/** Where an added meta team's sets come from. */
export type MetaTeamSource = "finalist" | "common";

/**
 * A common meta team as a full team to add: a finalist's own team sheet
 * when one had exactly these Pokémon (the newest event first), else each
 * Pokémon's most common set (comboSets — item, moves, ability, the admin's
 * spread or an estimated one). Pokémon with no metagame entry are left out.
 */
export function metaTeamPokemon(
  team: MetaTeam,
  meta: MetaDocument,
  spreads?: MetaSpreads,
): { pokemon: ParsedPokemon[]; source: MetaTeamSource } {
  const key = teamSpeciesKey(team.species);
  const tournaments = [...meta.official.tournaments].reverse();
  for (const tournament of tournaments) {
    const finalist = tournament.finalists?.find(
      (entry) => teamSpeciesKey(entry.team.map((mon) => mon.species)) === key,
    );
    if (finalist) return { pokemon: finalist.team, source: "finalist" };
  }
  const metaPokemon = meta.official.recent?.pokemon ?? meta.official.pokemon;
  return {
    pokemon: comboSets(team.species, metaPokemon, spreads).map((set) => set.pokemon),
    source: "common",
  };
}

/** A suggested name for a meta team: its first three Pokémon, and its best finish. */
export function metaTeamLabel(team: MetaTeam, tournamentName: (title: string) => string): string {
  const core = team.species.slice(0, 3).join(" ");
  return `${core} (#${team.best.placing} ${tournamentName(team.best.tournament)})`;
}

/** An event's winning team, as its open team sheet shows it. */
export interface EventWinner {
  tournament: MetaTournament;
  team: ParsedPokemon[];
  record: { wins: number; losses: number; ties: number };
  /** teamSpeciesKey of the team. */
  key: string;
}

/** Each event's winner whose team sheet matched (MetaTournament.finalists, placing 1), the newest event first. */
export function eventWinners(meta: MetaDocument): EventWinner[] {
  return [...meta.official.tournaments]
    .sort((a, b) => b.endDate.localeCompare(a.endDate))
    .flatMap((tournament) => {
      const winner = tournament.finalists?.find((finalist) => finalist.placing === 1);
      if (!winner) return [];
      return [
        {
          tournament,
          team: winner.team,
          record: winner.record,
          key: teamSpeciesKey(winner.team.map((mon) => mon.species)),
        },
      ];
    });
}

/** How the common meta teams are ordered on /admin/default-teams. */
export type MetaTeamSort = "topCut" | "usage" | "winRate";

/** Games a team needs for its win rate to rank it — fewer, and it goes after the ones that have them. */
export const MIN_WIN_RATE_ROUNDS = 30;

/**
 * The common meta teams in an order: by top-cut usage (how many made the top
 * cut with it), by usage (how many brought it — the data's own order), or by
 * win rate, with too few games (MIN_WIN_RATE_ROUNDS) last. Ties go to usage.
 */
export function sortMetaTeams(teams: MetaTeam[], by: MetaTeamSort): MetaTeam[] {
  const byUsage = (a: MetaTeam, b: MetaTeam) => b.teams - a.teams;
  const sorted = [...teams];
  if (by === "topCut") sorted.sort((a, b) => b.topUsage - a.topUsage || byUsage(a, b));
  else if (by === "winRate") {
    const rate = (team: MetaTeam) =>
      team.winRate !== null && team.rounds >= MIN_WIN_RATE_ROUNDS ? team.winRate : -1;
    sorted.sort((a, b) => rate(b) - rate(a) || byUsage(a, b));
  } else sorted.sort(byUsage);
  return sorted;
}

/** A team's usage, and when it wasn't brought as is, the most brought team five of its six share. */
export interface DefaultTeamUsage {
  entry: TeamUsageEntry | null;
  closest: TeamUsageEntry | null;
}

/** Looks up teams (by teamSpeciesKey) in a usage slice (the metagame job's aggregateTeamUsage). */
export function teamUsageLookup(slice: TeamUsageSlice): (key: string) => DefaultTeamUsage {
  const keyed = slice.entries.map((entry) => ({
    entry,
    key: teamSpeciesKey(entry.species.split("|")),
  }));
  const byKey = new Map(keyed.map(({ entry, key }) => [key, entry]));
  return (key) => {
    const entry = byKey.get(key) ?? null;
    if (entry) return { entry, closest: null };
    const species = new Set(key.split("|"));
    // Entries are most brought first: the first with five in common is the closest.
    const closest =
      keyed.find(
        (candidate) => candidate.key.split("|").filter((name) => species.has(name)).length === 5,
      )?.entry ?? null;
    return { entry: null, closest };
  };
}
