import movesData from "@/data/moves.json";
import { applyStatOverrides } from "@/lib/stats/applyStatOverrides";
import { MAX_TOTAL_STAT_POINTS, parseStatPoints } from "@/lib/stats/calculateFinalStats";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import type { BaseStats, ParsedPokemon, StatKey } from "@/types";
import type { MoveData } from "@/types/damage";
import { threatMatchups, type Matchup } from "./analyzeThreats";
import type { MetaThreatSet } from "./metaSets";

const MOVES = movesData as unknown as Record<string, MoveData>;

/** A stat's Stat Points cap. */
export const MAX_STAT_POINTS = 32;

export type BenchmarkKind = "ohko" | "twoHko" | "survive" | "outspeed";

/**
 * Stat Points to add for a result against a meta set: OHKO it (on every
 * roll), 2HKO it, survive its best hit, or outspeed it.
 */
export interface Benchmark {
  kind: BenchmarkKind;
  set: MetaThreatSet;
  /** Points to add, per stat. */
  add: Partial<Record<StatKey, number>>;
  /** Their sum. */
  cost: number;
  /** Your hit (OHKO / 2HKO) or theirs (survive). */
  move?: string;
  /** The hit's percent range with the points added — your min, or their max. */
  percent?: [number, number];
  /** Outspeed: their Speed, which yours goes past. */
  theirSpeed?: number;
}

function category(move: string): "Physical" | "Special" | null {
  const data = MOVES[normalizeSpeciesKey(move)];
  return data?.category === "Physical" || data?.category === "Special" ? data.category : null;
}

/** The fewest points in 1…max for `ok` (monotonic in it), or null. */
function fewest(max: number, ok: (points: number) => boolean): number | null {
  if (max < 1 || !ok(max)) return null;
  let low = 1;
  let high = max;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (ok(mid)) high = mid;
    else low = mid + 1;
  }
  return low;
}

/**
 * What a few more Stat Points would buy the Pokémon against the metagame's
 * sets: the fewest to add for each result it doesn't have yet — OHKO (else
 * 2HKO) with its best hit, survive a hit that OHKOs it (HP plus the matching
 * defense), outspeed it. Each within the per-stat cap; the total cap is for
 * the caller to weigh (`cost` against the free points). Cheapest first.
 */
export function statPointBenchmarks(
  mon: ParsedPokemon,
  sets: MetaThreatSet[],
  { limit = 8 }: { limit?: number } = {},
): Benchmark[] {
  const points = parseStatPoints(mon.evs);
  const room = (stat: StatKey) => MAX_STAT_POINTS - points[stat];
  const withAdded = (add: Partial<Record<StatKey, number>>) => {
    const sp: Partial<BaseStats> = {};
    for (const [stat, value] of Object.entries(add) as [StatKey, number][]) {
      sp[stat] = points[stat] + value;
    }
    return applyStatOverrides(mon, { sp });
  };
  const against = (set: MetaThreatSet, add: Partial<Record<StatKey, number>>): Matchup | null =>
    threatMatchups([withAdded(add)], [set])[0]?.matchups[0] ?? null;

  const found: Benchmark[] = [];
  for (const set of sets) {
    const now = against(set, {});
    if (!now) continue;

    // Offense: the stat your best hit uses.
    const hitCategory = now.yours && category(now.yours.move);
    if (now.yours && hitCategory && now.yours.minPercent < 100) {
      const stat: StatKey = hitCategory === "Physical" ? "atk" : "spa";
      for (const [kind, needed] of [
        ["ohko", 100],
        ["twoHko", 50],
      ] as const) {
        if (now.yours.minPercent >= needed) break;
        const at = (k: number) => against(set, { [stat]: k })?.yours;
        const k = fewest(room(stat), (k) => (at(k)?.minPercent ?? 0) >= needed);
        if (k === null) continue;
        const hit = at(k)!;
        found.push({
          kind,
          set,
          add: { [stat]: k },
          cost: k,
          move: hit.move,
          percent: [hit.minPercent, hit.maxPercent],
        });
        break;
      }
    }

    // Defense: a hit that OHKOs you — HP plus the defense it targets.
    const theirCategory = now.theirs && category(now.theirs.move);
    if (now.theirs && theirCategory && now.theirs.maxPercent >= 100) {
      const defense: StatKey = theirCategory === "Physical" ? "def" : "spd";
      let best: { hp: number; def: number } | null = null;
      for (let hp = 0; hp <= room("hp"); hp++) {
        if (best && hp >= best.hp + best.def) break;
        const survives = (def: number) =>
          (against(set, { hp, [defense]: def })?.theirs?.maxPercent ?? 100) < 100;
        const def = survives(0) ? 0 : fewest(room(defense), survives);
        if (def === null || hp + def === 0) continue;
        if (!best || hp + def < best.hp + best.def) best = { hp, def };
      }
      if (best) {
        const add = { ...(best.hp && { hp: best.hp }), ...(best.def && { [defense]: best.def }) };
        const hit = against(set, add)?.theirs;
        found.push({
          kind: "survive",
          set,
          add,
          cost: best.hp + best.def,
          move: hit?.move,
          percent: hit ? [hit.minPercent, hit.maxPercent] : undefined,
        });
      }
    }

    // Speed: outspeed it (not a tie).
    if (now.yourSpeed <= now.theirSpeed) {
      const k = fewest(room("spe"), (k) => {
        const matchup = against(set, { spe: k });
        return !!matchup && matchup.yourSpeed > matchup.theirSpeed;
      });
      if (k !== null) {
        found.push({
          kind: "outspeed",
          set,
          add: { spe: k },
          cost: k,
          theirSpeed: now.theirSpeed,
        });
      }
    }
  }
  return found.sort((a, b) => a.cost - b.cost || b.set.usage - a.set.usage).slice(0, limit);
}

/** Stat Points not yet spent (of the 66). */
export function freeStatPoints(mon: ParsedPokemon): number {
  const points = parseStatPoints(mon.evs);
  return MAX_TOTAL_STAT_POINTS - Object.values(points).reduce((sum, value) => sum + value, 0);
}

/** The Pokémon with a benchmark's points added. */
export function withBenchmark(mon: ParsedPokemon, benchmark: Benchmark): ParsedPokemon {
  const points = parseStatPoints(mon.evs);
  const sp: Partial<BaseStats> = {};
  for (const [stat, value] of Object.entries(benchmark.add) as [StatKey, number][]) {
    sp[stat] = points[stat] + value;
  }
  return applyStatOverrides(mon, { sp });
}
