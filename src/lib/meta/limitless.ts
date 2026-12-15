import abilityDescriptions from "@/data/abilityDescriptions.json";
import itemsData from "@/data/items.json";
import movesData from "@/data/moves.json";
import { NATURE_MODIFIERS } from "@/constants/natures";
import type { ParsedPokemon } from "@/types";
import type { OfficialPlayer, RoundResult } from "./officialTournament";

/**
 * Community tournaments from Limitless's public API (play.limitlesstcg.com/api,
 * no key; docs.limitlesstcg.com/developer), turned into the shape official
 * events have so the same aggregation runs on both. They're kept apart from
 * official ones everywhere (see PLANNING.md's "Metagame data"): only the "all
 * tournaments" summary has them. Like official events, never a player's name.
 */

/** Fewer players than this and an event isn't counted. */
export const MIN_PLAYERS = 50;
/** The share of players whose team must be there for an event to count. */
const MIN_LISTS = 0.9;

/** One entry of `GET /tournaments`. */
export interface LimitlessTournament {
  id: string;
  name: string;
  /** ISO timestamp. */
  date: string;
  players: number;
  /** The organizer's pick — not used: M-D events come as "CUSTOM" or even "M-C". */
  format?: string;
}

/** The part of `GET /tournaments/{id}/details` that's used. */
export interface LimitlessDetails {
  decklists: boolean;
  phases: { phase: number; type: string; mode: string }[];
}

interface LimitlessPokemon {
  id: string;
  name: string;
  item?: string | null;
  ability?: string | null;
  attacks?: (string | null)[];
  nature?: string | null;
}

/** One entry of `GET /tournaments/{id}/standings`, in no useful order. */
export interface LimitlessStanding {
  player: string;
  /** Null for many players who dropped or missed the top cut. */
  placing: number | null;
  record: { wins: number; losses: number; ties: number };
  /** The round they dropped in, or null. */
  drop: number | null;
  decklist?: LimitlessPokemon[] | null;
}

/** One entry of `GET /tournaments/{id}/pairings`. */
export interface LimitlessPairing {
  phase: number;
  round: number;
  player1: string;
  /** Missing for a bye. */
  player2?: string;
  /** A player, 0 for a tie, or -1 when nobody won: the match wasn't played. */
  winner?: string | number | null;
}

/** Why an event isn't counted, or null when it is. */
export function skipReason(details: LimitlessDetails): string | null {
  if (!details.decklists) return "no team lists";
  if (details.phases.length === 0 || details.phases.some((phase) => phase.mode === "BO1"))
    return "best of one";
  return null;
}

const lookupKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");
const byKey = (names: string[]) => new Map(names.map((name) => [lookupKey(name), name]));
const ITEMS = byKey(Object.values(itemsData).map((item) => item.name));
const MOVES = byKey(Object.values(movesData).map((move) => move.name));
const ABILITIES = byKey(Object.values(abilityDescriptions).map((ability) => ability.name));
const NATURES = byKey(Object.keys(NATURE_MODIFIERS));

/** Our own spelling of a name ("gengarite" → "Gengarite"), since some lists are typed by hand. */
function known(names: Map<string, string>, value: string | null | undefined): string | undefined {
  const name = value?.trim();
  return name ? (names.get(lookupKey(name)) ?? name) : undefined;
}

/** Cosmetic forms official events count as the plain species too. */
const COSMETIC: Record<string, string> = { "sinistcha-masterpiece": "Sinistcha" };

/**
 * Showdown's name from the id — "basculegion-f" → "Basculegion-F" — as the
 * API's own names are its site's ("Basculegion ♀", "Wash Rotom"). When the
 * name is just the id spelled out ("Iron Hands", "Kommo-o"), the name.
 */
export function limitlessSpeciesName({ id, name }: Pick<LimitlessPokemon, "id" | "name">): string {
  if (COSMETIC[id]) return COSMETIC[id];
  if (lookupKey(name) === lookupKey(id)) return name;
  return id
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("-");
}

function toParsedPokemon(mon: LimitlessPokemon): ParsedPokemon {
  return {
    species: limitlessSpeciesName(mon),
    item: known(ITEMS, mon.item),
    ability: known(ABILITIES, mon.ability),
    nature: known(NATURES, mon.nature),
    moves: (mon.attacks ?? []).flatMap((move) => known(MOVES, move) ?? []),
  };
}

/** Best first: by placing, then (those without one) by record. */
function byFinish(a: LimitlessStanding, b: LimitlessStanding): number {
  return (
    (a.placing ?? Infinity) - (b.placing ?? Infinity) ||
    b.record.wins - a.record.wins ||
    a.record.losses - b.record.losses
  );
}

/**
 * A finished event's players, anonymous, in final order — or null while it
 * isn't over (no winner yet) or when too many teams are missing.
 */
export function parseLimitlessEvent(
  standings: LimitlessStanding[],
  pairings: LimitlessPairing[],
): OfficialPlayer[] | null {
  if (!standings.some((player) => player.placing === 1)) return null;
  const withTeam = standings.filter((player) => player.decklist?.length);
  if (withTeam.length < MIN_LISTS * standings.length) return null;

  // `Infinity - Infinity` is NaN, which `||` passes over: both fall to the record.
  const ordered = [...standings].sort(byFinish);
  const placingOf = new Map(ordered.map((player, index) => [player.player, index + 1]));
  const firstPhase = Math.min(...pairings.map((pairing) => pairing.phase));
  const rounds = new Map<string, OfficialPlayer["rounds"]>();
  const topCut = new Set<string>();
  const add = (player: string, opponent: string | undefined, result: RoundResult) =>
    rounds.set(player, [
      ...(rounds.get(player) ?? []),
      { opponentPlacing: opponent ? (placingOf.get(opponent) ?? null) : null, result },
    ]);

  for (const { phase, player1, player2, winner } of [...pairings].sort(
    (a, b) => a.phase - b.phase || a.round - b.round,
  )) {
    if (phase > firstPhase) for (const player of [player1, player2]) if (player) topCut.add(player);
    if (!player2) {
      if (winner === player1) add(player1, undefined, "bye");
      continue;
    }
    // Nobody won (dropped, never showed up): not a result either way.
    if (winner === undefined || winner === null || winner === -1) continue;
    const resultFor = (player: string): RoundResult =>
      winner === 0 ? "tie" : winner === player ? "win" : "loss";
    add(player1, player2, resultFor(player1));
    add(player2, player1, resultFor(player2));
  }

  return ordered.flatMap((player, index): OfficialPlayer[] =>
    player.decklist?.length
      ? [
          {
            placing: index + 1,
            record: {
              wins: player.record.wins,
              losses: player.record.losses,
              ties: player.record.ties,
            },
            madeTopCut: topCut.has(player.player),
            dropped: player.drop !== null,
            team: player.decklist.map(toParsedPokemon),
            rounds: rounds.get(player.player) ?? [],
          },
        ]
      : [],
  );
}
