import { megaFormSpecies, stripMegaSuffix } from "@/lib/species/megaForm";
import type { OfficialPlayer, RoundResult } from "./officialTournament";

/**
 * How a full team did: the same six Pokémon pooled across tournaments, against
 * what its opponents brought, and round by round at its best finish. For the
 * Metagame page's team details. Exact team against exact team is left out: even
 * the most common pairs of teams meet only a handful of times.
 */

/** A round of one team's run: the result, and the opponent's placing and Pokémon (none for a bye). */
export interface RunRound {
  result: RoundResult;
  opponentPlacing?: number;
  /** In their forms: "Charizard-Mega-Y" when it held its stone. */
  opponent?: string[];
}

/** Matches against teams carrying a Pokémon. */
export interface VersusRecord {
  species: string;
  won: number;
  lost: number;
}

export interface TeamResult {
  /** The team's teamKey. */
  key: string;
  /** Players who brought it, at how many tournaments. */
  copies: number;
  tournaments: number;
  /** Matches with a winner; mirrors (the same six) left out, as they'd always be one each. */
  won: number;
  lost: number;
  /** Most met first. */
  versus: VersusRecord[];
  best: {
    placing: number;
    tournament: string;
    /** ISO date. */
    date: string;
    record: OfficialPlayer["record"];
    rounds: RunRound[];
  };
}

interface ResultEvent {
  title: string;
  startDate: string;
  players: OfficialPlayer[];
}

/** How many teams are kept beyond the ones asked for, most brought first. */
const MAX_TEAMS = 80;
/** Met fewer times than this, a Pokémon's record isn't kept. */
const MIN_MET = 5;

/** A team by its Pokémon, whatever the order and which of them holds a stone (as MetaCombos has them). */
export const teamKey = (species: string[]) =>
  [...new Set(species.map(stripMegaSuffix))].sort().join("|");
const keyOf = (player: OfficialPlayer) => teamKey(player.team.map((mon) => mon.species));
const formsOf = (player: OfficialPlayer) =>
  player.team.map((mon) => megaFormSpecies(mon.species, mon.item) ?? mon.species);

/** A player's rounds with what each opponent brought. `players`: everyone at the event. */
export function runOf(player: OfficialPlayer, players: OfficialPlayer[]): RunRound[] {
  return player.rounds.map(({ result, opponentPlacing }) => {
    if (opponentPlacing === null) return { result };
    const opponent = players.find((other) => other.placing === opponentPlacing);
    return { result, opponentPlacing, ...(opponent && { opponent: formsOf(opponent) }) };
  });
}

/** Every `required` team brought (by teamKey), then the most common others, two copies or more. */
export function aggregateTeamResults(
  events: ResultEvent[],
  required: string[] = [],
  limit = MAX_TEAMS,
): TeamResult[] {
  const groups = new Map<string, { event: ResultEvent; player: OfficialPlayer }[]>();
  for (const event of events)
    for (const player of event.players) {
      const key = keyOf(player);
      groups.set(key, [...(groups.get(key) ?? []), { event, player }]);
    }
  const wanted = new Set(required);
  const common = [...groups]
    .filter(([key, copies]) => copies.length > 1 && !wanted.has(key))
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key]) => key);

  const byPlacing = new Map(
    events.map((event) => [
      event,
      new Map(event.players.map((player) => [player.placing, player] as const)),
    ]),
  );
  return [...wanted, ...common].flatMap((key): TeamResult[] => {
    const copies = groups.get(key);
    if (!copies) return [];
    let won = 0;
    let lost = 0;
    const versus = new Map<string, VersusRecord>();
    for (const { event, player } of copies)
      for (const { opponentPlacing, result } of player.rounds) {
        if (opponentPlacing === null || (result !== "win" && result !== "loss")) continue;
        const opponent = byPlacing.get(event)!.get(opponentPlacing);
        if (!opponent || keyOf(opponent) === key) continue;
        if (result === "win") won++;
        else lost++;
        for (const species of new Set(formsOf(opponent))) {
          const record = versus.get(species) ?? { species, won: 0, lost: 0 };
          if (result === "win") record.won++;
          else record.lost++;
          versus.set(species, record);
        }
      }
    // The best finish; level, the one at the larger event.
    const best = copies.reduce((a, b) =>
      (b.player.placing - a.player.placing || a.event.players.length - b.event.players.length) < 0
        ? b
        : a,
    );
    return [
      {
        key,
        copies: copies.length,
        tournaments: new Set(copies.map((copy) => copy.event)).size,
        won,
        lost,
        versus: [...versus.values()]
          .filter((record) => record.won + record.lost >= MIN_MET)
          .sort((a, b) => b.won + b.lost - a.won - a.lost || a.species.localeCompare(b.species)),
        best: {
          placing: best.player.placing,
          tournament: best.event.title,
          date: best.event.startDate,
          record: best.player.record,
          rounds: runOf(best.player, best.event.players),
        },
      },
    ];
  });
}

/** Fewer matches than this against a Pokémon say nothing yet. */
export const MIN_MATCHES = 15;
/** How far from the team's other matches (in standard errors) counts as a hint, and as clear. */
const HINT = 1.3;
const CLEAR = 2.5;

export interface Matchup extends VersusRecord {
  winRate: number;
  /** Too far from the team's other matches to be chance; otherwise it's only a hint. */
  clear: boolean;
}

/**
 * What a team loses to and beats more than it usually does: its record
 * against each Pokémon next to its record in all its other matches, so a
 * strong team's list isn't just everything it beats. Furthest off first.
 */
export function teamMatchups(
  { won, lost, versus }: Pick<TeamResult, "won" | "lost" | "versus">,
  limit = 5,
): { losses: Matchup[]; wins: Matchup[] } {
  const total = won + lost;
  const usual = total ? won / total : 0;
  const scored = versus.flatMap((record) => {
    const met = record.won + record.lost;
    const others = total - met;
    if (met < MIN_MATCHES || others < MIN_MATCHES) return [];
    const error = Math.sqrt(usual * (1 - usual) * (1 / met + 1 / others));
    if (!error) return [];
    const winRate = record.won / met;
    const score = (winRate - (won - record.won) / others) / error;
    return [{ score, matchup: { ...record, winRate, clear: Math.abs(score) >= CLEAR } }];
  });
  const pick = (sign: 1 | -1) =>
    scored
      .filter(({ score }) => score * sign >= HINT)
      .sort((a, b) => (b.score - a.score) * sign)
      .slice(0, limit)
      .map(({ matchup }) => matchup);
  return { losses: pick(-1), wins: pick(1) };
}
