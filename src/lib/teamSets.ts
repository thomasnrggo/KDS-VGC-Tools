import { speciesIdentity } from "@/lib/teamIdentity";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { parseStatPoints } from "@/lib/stats/calculateFinalStats";
import type { ParsedPokemon, Team } from "@/types";

/** One of your sets of a Pokémon, from your teams — the same set on several teams once. */
export interface OwnTeamSet {
  pokemon: ParsedPokemon;
  /** The teams it's on (names), the most recently edited first. */
  teams: string[];
  /** Whether all of them are archived (listed after the active ones). */
  archived: boolean;
}

/** The labels a paste's Stat Points line uses, in its order. */
const STAT_LABELS = [
  ["hp", "HP"],
  ["atk", "Atk"],
  ["def", "Def"],
  ["spa", "SpA"],
  ["spd", "SpD"],
  ["spe", "Spe"],
] as const;

/** A Stat Points line without its zeros, in stat order: "2 HP / 32 Atk / 32 Spe". */
export function compactStatPoints(evs: string | undefined): string {
  const points = parseStatPoints(evs);
  return STAT_LABELS.filter(([key]) => points[key] > 0)
    .map(([key, label]) => `${points[key]} ${label}`)
    .join(" / ");
}

/**
 * How a set is told apart: its item, ability, nature, Stat Points and moves —
 * the moves in any order, the Stat Points however they're written.
 */
function setSignature(mon: ParsedPokemon): string {
  return JSON.stringify([
    normalizeSpeciesKey(mon.item ?? ""),
    normalizeSpeciesKey(mon.ability ?? ""),
    (mon.nature ?? "").toLowerCase(),
    compactStatPoints(mon.evs),
    (mon.moves ?? [])
      .filter(Boolean)
      .map((move) => normalizeSpeciesKey(move))
      .sort(),
  ]);
}

/**
 * Your sets of `species` from your teams — for the Team Builder to offer
 * when you pick that Pokémon ("your Incineroar from Ychutte balance"). A Mega
 * counts as its base species (a set stores the base species holding the
 * stone). Leaves out `excludeTeamId` (the team being built) and sets with no
 * moves (a Pokémon only picked, never built). The same set on several teams
 * is one entry; active teams' sets come first, the most recently edited
 * first.
 */
export function setsFromOwnTeams(
  teams: Team[],
  species: string,
  excludeTeamId?: string,
): OwnTeamSet[] {
  const identity = speciesIdentity(species);
  const bySignature = new Map<string, OwnTeamSet & { updatedAt: string }>();
  const ordered = [...teams].sort(
    (a, b) =>
      Number(!!a.archivedAt) - Number(!!b.archivedAt) || b.updatedAt.localeCompare(a.updatedAt),
  );
  for (const team of ordered) {
    if (team.id === excludeTeamId) continue;
    for (const mon of team.pokemon) {
      if (speciesIdentity(mon.species) !== identity) continue;
      if (!(mon.moves ?? []).some(Boolean)) continue;
      const signature = setSignature(mon);
      const found = bySignature.get(signature);
      if (found) {
        if (!found.teams.includes(team.name)) found.teams.push(team.name);
        found.archived &&= !!team.archivedAt;
      } else {
        bySignature.set(signature, {
          pokemon: mon,
          teams: [team.name],
          archived: !!team.archivedAt,
          updatedAt: team.updatedAt,
        });
      }
    }
  }
  return [...bySignature.values()]
    .sort(
      (a, b) => Number(a.archived) - Number(b.archived) || b.updatedAt.localeCompare(a.updatedAt),
    )
    .map(({ pokemon, teams: names, archived }) => ({ pokemon, teams: names, archived }));
}

/** Whether `mon` is that set already (the slot holds it). */
export function isSameSet(mon: ParsedPokemon | null, set: ParsedPokemon): boolean {
  return (
    !!mon &&
    speciesIdentity(mon.species) === speciesIdentity(set.species) &&
    setSignature(mon) === setSignature(set)
  );
}
