import type { ParsedPokemon } from "@/types";
import type { MetaCombos, MetaPokemon, TeamUsageSlice } from "./aggregateMeta";
import type { RunRound, TeamResult } from "./teamResults";

/** How many of the newest events make up the "recent" metagame. */
export const RECENT_EVENTS = 4;

/**
 * "Recent" when community events count too: by days, counted back from the
 * newest event — there are several a day, so the newest 4 would be one evening.
 */
export const RECENT_DAYS = 14;

/** Which events the Metagame page counts: official ones only, or community ones too. */
export type MetaSource = "official" | "all";

export interface MetaSlice {
  teams: number;
  /** Teams in the top 32 of their event. */
  topTeams: number;
  /** Most-used first. */
  pokemon: MetaPokemon[];
  /** Pairs, trios, quads and full teams — absent in documents written before they existed. */
  combos?: MetaCombos;
}

/**
 * `meta/{regulationId}` in Firestore — what the metagame job
 * (scripts/update-meta.mjs) writes and the app reads through useMeta. See
 * PLANNING.md's "Metagame data". Keep the two in step: the job is plain
 * JavaScript, so this type is the only check on the shape.
 */
export interface MetaDocument {
  regulationId: string;
  /** ISO timestamp of the job run that wrote it. */
  updatedAt: string;
  /** Official tournaments (Regionals, Internationals, Worlds). */
  official: {
    /** Credit line, e.g. "pokedata.ovh (RK9 team lists)". */
    source: string;
    division: string;
    /** Oldest first — each Pokémon's `history` follows this order. */
    tournaments: MetaTournament[];
    /** The whole regulation (teams, topTeams, pokemon). */
    teams: number;
    topTeams: number;
    pokemon: MetaPokemon[];
    combos?: MetaCombos;
    /** The newest RECENT_EVENTS events only — absent in documents written before it existed. */
    recent?: MetaSlice & { tournamentIds: string[] };
  };
}

/**
 * `meta/{regulationId}:all` — official and community tournaments together,
 * for the Metagame page's "All tournaments". Its own document, so everything
 * else (the team analysis, the calculator's sets…) stays on official events
 * and nobody downloads it without asking for it. No per-event histories: too
 * many events to chart, and to fit in one document.
 */
export interface MetaAllDocument {
  regulationId: string;
  updatedAt: string;
  all: {
    /** Oldest first. Only the recent ones carry their finalists (each one's own document has them). */
    tournaments: MetaTournament[];
    /** The whole regulation (teams, topTeams, pokemon — each with an empty `history`). */
    teams: number;
    topTeams: number;
    pokemon: MetaPokemon[];
    combos?: MetaCombos;
    /** The last RECENT_DAYS days. */
    recent: MetaSlice & { tournamentIds: string[] };
  };
}

/** A regulation's MetaAllDocument id in `meta`. (Regulation ids never have a colon.) */
export const metaAllId = (regulationId: string) => `${regulationId}:all`;

/**
 * `meta/{regulationId}:results` (official events) and
 * `meta/{regulationId}:all:results` (community ones too) — how the most common
 * full teams did over the whole regulation (src/lib/meta/teamResults.ts).
 * Loaded when a team's details open.
 */
export interface MetaResultsDocument {
  regulationId: string;
  updatedAt: string;
  teams: TeamResult[];
}

export const metaResultsId = (regulationId: string, source: MetaSource) =>
  `${source === "all" ? metaAllId(regulationId) : regulationId}:results`;

/** `meta/{regulationId}/tournaments/{id}` — one event on its own, for the page's tournament chips. */
export interface MetaTournamentDocument extends MetaSlice {
  regulationId: string;
  updatedAt: string;
  tournament: MetaTournament;
}

export interface MetaTournament {
  id: string;
  title: string;
  /** ISO dates. */
  startDate: string;
  endDate: string;
  teams: number;
  /** A community tournament (from Limitless) — absent for an official one. */
  community?: boolean;
  /** The winner and the runner-up, when their team sheets matched — absent in documents written before they existed. */
  finalists?: MetaFinalist[];
}

/** A finalist's team as its open team sheet shows it — never the player. */
export interface MetaFinalist {
  placing: number;
  record: { wins: number; losses: number; ties: number };
  team: ParsedPokemon[];
  /** Round by round — only in the event's own document, and absent in ones written before it existed. */
  rounds?: RunRound[];
}

/** "2027 Puebla Pokémon VGC Regional Championships" → "Puebla"; "2026 Pokémon VGC World Championship" → "Worlds". */
export function shortTournamentName(title: string): string {
  if (/World Championship/i.test(title)) return "Worlds";
  return (
    title
      .replace(/^\d{4}\s+/, "")
      .replace(/\s*Pok[eé]mon VGC?\s*/i, " ")
      .replace(/\s*(Regional|International|Special) Championships?\s*$/i, (match) =>
        /International/i.test(match) ? " IC" : /Special/i.test(match) ? " SPE" : "",
      )
      .trim() || title
  );
}

/**
 * `meta/{regulationId}/teamUsage/{all|recent}` — every full team's usage (by
 * species) over the whole regulation or the recent events, for
 * /admin/default-teams. Their own documents, so the Metagame pages don't
 * download them, and one per slice, to stay under Firestore's 1MB.
 */
export interface MetaTeamUsageDocument extends TeamUsageSlice {
  regulationId: string;
  updatedAt: string;
}
