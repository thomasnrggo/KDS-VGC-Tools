import { formatPokemonPaste, formatTeamPaste } from "./formatPokemonPaste";
import { splitIntoBlocks } from "./parseTeam";
import type { LeadBackPicks } from "./slotPicks";
import { speciesIdentity } from "./teamIdentity";
import type {
  MatchupPlan,
  Opponent,
  ParsedPokemon,
  PokemonSlot,
  Team,
  TeamCalc,
  Tournament,
} from "@/types";

/**
 * Everything that picks from a team's roster saves positions (lead/back
 * picks, per-Pokémon notes, logged games). When the roster changes — a
 * Pokémon removed, or one moved to another place — each of those is
 * remapped with a SlotMap, so it keeps pointing at the same Pokémon; a pick
 * of a removed Pokémon is cleared.
 */
export type SlotMap = (slot: number) => PokemonSlot;

/** Removing the Pokémon at `removed`: later ones shift down a place, it's cleared. */
export function removalMap(removed: number): SlotMap {
  return (slot) => (slot === removed ? null : slot > removed ? slot - 1 : slot);
}

/** Moving the Pokémon at `from` to `to`: it lands there, the ones between shift a place. */
export function moveMap(from: number, to: number): SlotMap {
  return (slot) => {
    if (slot === from) return to;
    if (from < to && slot > from && slot <= to) return slot - 1;
    if (to < from && slot >= to && slot < from) return slot + 1;
    return slot;
  };
}

function remapSlot(slot: PokemonSlot | undefined, map: SlotMap): PokemonSlot {
  return slot === null || slot === undefined ? null : map(slot);
}

export function shiftSlot(slot: PokemonSlot | undefined, removed: number): PokemonSlot {
  return remapSlot(slot, removalMap(removed));
}

/** Lead/back picks, remapped (see SlotMap). */
export function remapPicks<T extends LeadBackPicks>(picks: T, map: SlotMap): T {
  const remap = (slot: PokemonSlot) => remapSlot(slot, map);
  return {
    ...picks,
    leadPair: [remap(picks.leadPair[0]), remap(picks.leadPair[1])],
    backPair: [remap(picks.backPair[0]), remap(picks.backPair[1])],
    ...(picks.backAlt !== undefined && { backAlt: remapSlot(picks.backAlt, map) }),
  };
}

/** Notes keyed by roster position, re-keyed (a removed Pokémon's are dropped). */
export function remapNotes(
  notes: Record<number, string> | undefined,
  map: SlotMap,
): Record<number, string> | undefined {
  if (!notes) return notes;
  const next: Record<number, string> = {};
  for (const [key, value] of Object.entries(notes)) {
    const slot = map(Number(key));
    if (slot !== null) next[slot] = value;
  }
  return next;
}

/** Your side of a matchup's plans (Plan A and Plans B+); their picks point at their roster, so stay. */
export function remapMatchupPlan(plan: MatchupPlan, map: SlotMap): MatchupPlan {
  return {
    ...remapPicks(plan, map),
    ...(plan.morePlans && {
      morePlans: plan.morePlans.map((more) => remapPicks(more, map)),
    }),
  };
}

/** A tournament's logged games, with your picks remapped — only when it was played with this team. */
export function remapTournament(tournament: Tournament, teamId: string, map: SlotMap): Tournament {
  if (tournament.teamId !== teamId) return tournament;
  return {
    ...tournament,
    rounds: tournament.rounds.map((round) => ({
      ...round,
      games: round.games.map((game) => ({
        ...game,
        myPicks: game.myPicks.map((slot) => remapSlot(slot, map)) as typeof game.myPicks,
      })) as typeof round.games,
    })),
  };
}

/** A team's own slot references — per-Pokémon notes and combinations — remapped. */
function remapTeamSlots(team: Team, pokemon: Team["pokemon"], map: SlotMap): Team {
  return {
    ...team,
    pokemon,
    rawPaste: formatTeamPaste(pokemon),
    pokemonNotes: remapNotes(team.pokemonNotes, map),
    ...(team.combinations && {
      combinations: team.combinations.map((combination) => remapPicks(combination, map)),
    }),
  };
}

/**
 * The saved calcs a team loses when its roster becomes `next`: those of its
 * Pokémon that are no longer on it (a Mega is the same Pokémon). Calcs filed
 * under a Pokémon that wasn't on the team, or under none, aren't part of it.
 */
export function calcsLost(team: Team, next: ParsedPokemon[]): TeamCalc[] {
  const kept = new Set(next.map((mon) => speciesIdentity(mon.species)));
  const gone = new Set(
    team.pokemon.map((mon) => speciesIdentity(mon.species)).filter((species) => !kept.has(species)),
  );
  return (team.calcs ?? []).filter((calc) => calc.species !== null && gone.has(calc.species));
}

/** `team` without the saved calcs it loses when its roster becomes `next` (the roster itself is left as is). */
export function withoutLostCalcs(team: Team, next: ParsedPokemon[]): Team {
  const lost = new Set(calcsLost(team, next));
  if (lost.size === 0) return team;
  return { ...team, calcs: team.calcs?.filter((calc) => !lost.has(calc)) };
}

/** The team without its Pokémon at `removed`: roster, paste, per-Pokémon notes, combinations and its saved calcs. */
export function teamWithoutSlot(team: Team, removed: number): Team {
  const pokemon = team.pokemon.filter((_, index) => index !== removed);
  return remapTeamSlots(withoutLostCalcs(team, pokemon), pokemon, removalMap(removed));
}

/** The team with its Pokémon at `from` moved to `to` (the ones between shift a place). */
export function teamWithPokemonMoved(team: Team, from: number, to: number): Team {
  if (from === to || !team.pokemon[from] || to < 0 || to >= team.pokemon.length) return team;
  const pokemon = [...team.pokemon];
  const [moved] = pokemon.splice(from, 1);
  pokemon.splice(to, 0, moved);
  return remapTeamSlots(team, pokemon, moveMap(from, to));
}

/** Their side of a matchup's plans: the picks you expect and your notes per Pokémon; your own picks stay. */
export function remapTheirSide(plan: MatchupPlan, map: SlotMap): MatchupPlan {
  return {
    ...plan,
    ...(plan.theirs && { theirs: remapPicks(plan.theirs, map) }),
    ...(plan.pokemonNotes && { pokemonNotes: remapNotes(plan.pokemonNotes, map) }),
    ...(plan.morePlans && {
      morePlans: plan.morePlans.map((more) =>
        more.theirs ? { ...more, theirs: remapPicks(more.theirs, map) } : more,
      ),
    }),
  };
}

/**
 * An opponent's paste for its new roster `next`: a Pokémon that didn't change
 * keeps its text as pasted, and a changed one is written with only what's
 * known (an opponent's nature and Stat Points often aren't).
 */
export function opponentRosterPaste(team: Team, next: ParsedPokemon[]): string {
  const blocks = splitIntoBlocks(team.rawPaste);
  const isAligned = blocks.length === team.pokemon.length;
  return next
    .map((mon) => {
      const index = isAligned ? team.pokemon.indexOf(mon) : -1;
      return index === -1 ? formatPokemonPaste(mon, { asKnown: true }) : blocks[index];
    })
    .join("\n\n");
}

/** The opponent with `team`, their side of every plan against it remapped. */
function opponentWithTeam(opponent: Opponent, team: Team, map: SlotMap): Opponent {
  return {
    ...opponent,
    team,
    plansByTeamId: Object.fromEntries(
      Object.entries(opponent.plansByTeamId).map(([id, plan]) => [id, remapTheirSide(plan, map)]),
    ),
  };
}

/** The opponent without its Pokémon at `removed`; plans lose that pick and keep the others. */
export function opponentWithoutPokemon(opponent: Opponent, removed: number): Opponent {
  if (!opponent.team.pokemon[removed]) return opponent;
  const team = teamWithoutSlot(opponent.team, removed);
  team.rawPaste = opponentRosterPaste(opponent.team, team.pokemon);
  return opponentWithTeam(opponent, team, removalMap(removed));
}

/**
 * Where each Pokémon of `before` is in `after`, a roster pasted over it: the
 * same species wherever it went; one swapped for a Pokémon that's new keeps
 * its place; one that's gone is cleared.
 */
export function replacementMap(before: ParsedPokemon[], after: ParsedPokemon[]): SlotMap {
  const afterKeys = after.map((mon) => speciesIdentity(mon.species));
  const taken = new Set<number>();
  const slots = before.map((mon) => {
    const key = speciesIdentity(mon.species);
    const slot = afterKeys.findIndex((other, index) => other === key && !taken.has(index));
    if (slot === -1) return null;
    taken.add(slot);
    return slot;
  });
  return (slot) => slots[slot] ?? (slot < after.length && !taken.has(slot) ? slot : null);
}

/** The opponent with `team` pasted over its own; plans follow the Pokémon that stay (replacementMap). */
export function opponentWithNewTeam(opponent: Opponent, team: Team): Opponent {
  return opponentWithTeam(opponent, team, replacementMap(opponent.team.pokemon, team.pokemon));
}

/** The opponent with its Pokémon at `from` moved to `to`, every plan against it following. */
export function opponentWithPokemonMoved(opponent: Opponent, from: number, to: number): Opponent {
  const team = teamWithPokemonMoved(opponent.team, from, to);
  if (team === opponent.team) return opponent;
  team.rawPaste = opponentRosterPaste(opponent.team, team.pokemon);
  return opponentWithTeam(opponent, team, moveMap(from, to));
}

/** Lead/back picks with the removed Pokémon's slot cleared and later ones shifted. */
export function picksWithoutSlot<T extends LeadBackPicks>(picks: T, removed: number): T {
  return remapPicks(picks, removalMap(removed));
}

export function notesWithoutSlot(
  notes: Record<number, string> | undefined,
  removed: number,
): Record<number, string> | undefined {
  return remapNotes(notes, removalMap(removed));
}

export function matchupPlanWithoutSlot(plan: MatchupPlan, removed: number): MatchupPlan {
  return remapMatchupPlan(plan, removalMap(removed));
}

export function tournamentWithoutSlot(
  tournament: Tournament,
  teamId: string,
  removed: number,
): Tournament {
  return remapTournament(tournament, teamId, removalMap(removed));
}
