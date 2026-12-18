import movesData from "@/data/moves.json";
import {
  calculateDamage,
  getMoveFlags,
  isGrounded,
  resolveTypes,
  splitsInDoubles,
} from "@/lib/damage/calculateDamage";
import { computeBattleStat } from "@/lib/stats/battleStats";
import { calculateFinalStats } from "@/lib/stats/calculateFinalStats";
import { resolveEffectiveAbility } from "@/lib/species/resolveEffectiveAbility";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { intimidateStage } from "@/lib/threats/analyzeThreats";
import type { DamageCalcOptions, ParsedPokemon } from "@/types";
import type { MoveData } from "@/types/damage";

const MOVES = movesData as unknown as Record<string, MoveData>;

export type TurnSide = "yours" | "theirs";
/** Which damage roll a hit counts at: its lowest, the middle, its highest. */
export type TurnRoll = "low" | "medium" | "high";
/** A side's Fake Out: which of its two uses it, on which of the other side's. */
export interface FakeOutPlan {
  user: 0 | 1;
  target: 0 | 1;
}

export interface TurnInput {
  yours: [ParsedPokemon, ParsedPokemon];
  theirs: [ParsedPokemon, ParsedPokemon];
  /** Weather, terrain, Fairy Aura, Gravity — the rest is set per hit. */
  field?: Pick<DamageCalcOptions, "weather" | "terrain" | "fairyAura" | "gravity">;
  tailwind?: { yours?: boolean; theirs?: boolean };
  trickRoom?: boolean;
  roll?: TurnRoll;
  /** The other side's Pokémon each side hits; omitted or null: the one it does most to (see autoFocus). */
  focus?: { yours?: 0 | 1 | null; theirs?: 0 | 1 | null };
  fakeOut?: { yours?: FakeOutPlan | null; theirs?: FakeOutPlan | null };
}

/** One Pokémon's best hit on one target. */
export interface TurnHit {
  move: string;
  minPercent: number;
  maxPercent: number;
  priority: number;
  /** A spread move (Earthquake, Heat Wave) — it hits both of the other side, at ×0.75. */
  spread: boolean;
  /**
   * Dragon Darts: one dart at each of the other side (the damage here is one
   * dart's), both at one when the other can't be hit.
   */
  splits: boolean;
}

/** What one side's two do to one of the other side's, together. */
export interface FocusFire {
  /** The side hitting. */
  side: TurnSide;
  /** The other side's Pokémon (0 or 1). */
  target: 0 | 1;
  /** Each of the side's two's best hit on it (null: nothing damaging). */
  hits: [TurnHit | null, TurnHit | null];
  /** Both hits added up, lowest and highest roll. */
  minPercent: number;
  maxPercent: number;
  /** Whether both together KO it at the chosen roll. */
  kos: boolean;
}

/** One Pokémon's place in the turn. */
export interface TurnActor {
  side: TurnSide;
  index: 0 | 1;
  /** Its Speed in this turn (Tailwind, items and abilities included). */
  speed: number;
  /** The move it uses and its priority. */
  move: string | null;
  priority: number;
}

/** Something that happened, in order. */
export type TurnEvent =
  | {
      kind: "hit";
      side: TurnSide;
      index: 0 | 1;
      move: string;
      /** Each target hit (the other side's), with the damage at the roll and whether it fainted. */
      targets: { index: 0 | 1; percent: number; fainted: boolean }[];
      fakeOut?: boolean;
    }
  /** Its Fake Out did nothing to `target` (the other side's): a Ghost type, Psychic Terrain, Armor Tail, … */
  | { kind: "fake-out-failed"; side: TurnSide; index: 0 | 1; target: 0 | 1 }
  | { kind: "flinched"; side: TurnSide; index: 0 | 1 }
  | { kind: "fainted-before-moving"; side: TurnSide; index: 0 | 1 };

export interface TurnResult {
  /** All four, in the order they move. */
  order: TurnActor[];
  /** Each side's focus fire on each of the other side's. */
  focusFire: FocusFire[];
  /** Who each side ended up focusing. */
  focus: { yours: 0 | 1; theirs: 0 | 1 };
  events: TurnEvent[];
  /** HP left (%) after the turn, per side. */
  hpLeft: { yours: [number, number]; theirs: [number, number] };
}

const other = (side: TurnSide): TurnSide => (side === "yours" ? "theirs" : "yours");
const ability = (mon: ParsedPokemon) => resolveEffectiveAbility(mon.species, mon.item, mon.ability);
const clampStage = (stage: number) => Math.max(-6, Math.min(6, stage));

/** A hit's damage at a roll. */
export function atRoll(min: number, max: number, roll: TurnRoll): number {
  return roll === "low" ? min : roll === "high" ? max : (min + max) / 2;
}

/** The Attack stage `attacker` fights at after the other side's Intimidates. */
function intimidatedStage(attacker: ParsedPokemon, opponents: ParsedPokemon[]): number {
  return clampStage(opponents.reduce((stage, foe) => stage + intimidateStage(attacker, foe), 0));
}

function speedOf(mon: ParsedPokemon, tailwind: boolean, field: TurnInput["field"]): number {
  const stats = calculateFinalStats(mon);
  if (!stats) return 0;
  return computeBattleStat("spe", {
    stats,
    stages: {},
    item: mon.item,
    ability: ability(mon),
    types: resolveTypes(mon.species, mon.item) ?? [],
    statused: false,
    paralyzed: false,
    weather: field?.weather,
    terrain: field?.terrain,
    tailwind,
  }).value;
}

function movePriority(key: string, field: TurnInput["field"]): number {
  return (
    getMoveFlags(key).priority ?? (key === "grassy-glide" && field?.terrain === "Grassy" ? 1 : 0)
  );
}

/**
 * `attacker`'s damage on `defender` with `move` in doubles (a spread move at
 * ×0.75, Dragon Darts one dart unless `hits` says), or null.
 */
function hitWith(
  attacker: ParsedPokemon,
  defender: ParsedPokemon,
  move: string,
  atkStage: number,
  field: TurnInput["field"],
  hits?: number,
): TurnHit | null {
  const key = normalizeSpeciesKey(move);
  const data = MOVES[key];
  if (!data || data.category === "Status") return null;
  const result = calculateDamage(attacker, defender, move, {
    ...field,
    isDoublesFormat: true,
    attackerHitsMultipleTargets: !!data.isSpread,
    attackerStages: atkStage ? { atk: atkStage } : undefined,
    hits,
  });
  if (!result) return null;
  return {
    move: data.name ?? move,
    minPercent: result.minPercent,
    maxPercent: result.maxPercent,
    priority: movePriority(key, field),
    spread: !!data.isSpread,
    splits: splitsInDoubles(key),
  };
}

/** Abilities that stop priority moves aimed at their holder or its partner. */
const BLOCKS_PRIORITY = new Set(["Armor Tail", "Queenly Majesty", "Dazzling"]);
/** Abilities whose holder doesn't flinch from Fake Out (it still takes the damage). */
const NO_FLINCH = new Set(["Inner Focus", "Shield Dust"]);

/**
 * Whether a priority move of `user`'s fails on `target`, a foe: Psychic
 * Terrain (a grounded target), or Armor Tail and the like on it or its
 * `partner` (null once it's fainted).
 */
export function priorityBlocked(
  user: ParsedPokemon,
  target: ParsedPokemon,
  partner: ParsedPokemon | null,
  field: TurnInput["field"],
): boolean {
  const types = resolveTypes(target.species, target.item) ?? [];
  if (
    field?.terrain === "Psychic" &&
    isGrounded(types, ability(target), target.item, field.gravity)
  ) {
    return true;
  }
  // Mold Breaker (Tinkaton) goes through the abilities.
  if (ability(user) === "Mold Breaker") return false;
  return [target, partner].some((mon) => mon && BLOCKS_PRIORITY.has(ability(mon) ?? ""));
}

/** Whether `user`'s Fake Out does damage to `target` without the flinch. */
export function resistsFlinch(user: ParsedPokemon, target: ParsedPokemon): boolean {
  if (target.item === "Covert Cloak") return true;
  return ability(user) !== "Mold Breaker" && NO_FLINCH.has(ability(target) ?? "");
}

/** `attacker`'s best hit on `defender` (most damage at the roll; Fake Out and recharge moves left out). */
function bestHit(
  attacker: ParsedPokemon,
  defender: ParsedPokemon,
  atkStage: number,
  field: TurnInput["field"],
  roll: TurnRoll,
): TurnHit | null {
  let best: TurnHit | null = null;
  for (const move of attacker.moves ?? []) {
    const key = normalizeSpeciesKey(move);
    if (key === "fake-out") continue;
    if (/must recharge|cannot move next turn/i.test(MOVES[key]?.shortDesc ?? "")) continue;
    const hit = hitWith(attacker, defender, move, atkStage, field);
    if (!hit) continue;
    if (
      !best ||
      atRoll(hit.minPercent, hit.maxPercent, roll) > atRoll(best.minPercent, best.maxPercent, roll)
    ) {
      best = hit;
    }
  }
  return best;
}

/**
 * A side's target when none is picked: one both can KO — the one that moves
 * first, if both can be — else the one they do most to together.
 */
function autoFocus(fire: FocusFire[], speeds: [number, number], trickRoom: boolean): 0 | 1 {
  const [a, b] = fire;
  if (a.kos && b.kos) {
    const aFirst = trickRoom ? speeds[0] <= speeds[1] : speeds[0] >= speeds[1];
    return aFirst ? 0 : 1;
  }
  if (a.kos !== b.kos) return a.kos ? 0 : 1;
  return a.maxPercent >= b.maxPercent ? 0 : 1;
}

/**
 * One turn of a 2v2, as the Damage Calculator's 2v2 mode shows it: each of
 * your two's best hit on each of theirs and back (Intimidate on entry
 * counted, spread moves at ×0.75 on both), the four in move order (priority,
 * then Speed — reversed under Trick Room, doubled by a side's Tailwind), and
 * the turn played out: Fake Out first (its target doesn't move, unless
 * something stops it — see priorityBlocked), then each
 * Pokémon hits its side's focus — the other one when that's fainted —
 * a spread move hitting both; one fainted before its turn doesn't move.
 * Damage counts at the chosen roll. Protect, switching, redirection and
 * recovery aren't modelled.
 */
export function simulateTurn(input: TurnInput): TurnResult {
  const field = input.field ?? {};
  const roll = input.roll ?? "high";
  const trickRoom = !!input.trickRoom;
  const sides = { yours: input.yours, theirs: input.theirs };
  const stage = {
    yours: input.yours.map((mon) => intimidatedStage(mon, input.theirs)) as [number, number],
    theirs: input.theirs.map((mon) => intimidatedStage(mon, input.yours)) as [number, number],
  };
  const speeds = {
    yours: input.yours.map((mon) => speedOf(mon, !!input.tailwind?.yours, field)) as [
      number,
      number,
    ],
    theirs: input.theirs.map((mon) => speedOf(mon, !!input.tailwind?.theirs, field)) as [
      number,
      number,
    ],
  };

  // Every best hit: hits[side][attacker][target].
  const hits = {} as Record<TurnSide, [TurnHit | null, TurnHit | null][]>;
  for (const side of ["yours", "theirs"] as TurnSide[]) {
    hits[side] = sides[side].map((attacker, i) =>
      sides[other(side)].map((defender) =>
        bestHit(attacker, defender, stage[side][i], field, roll),
      ),
    ) as [TurnHit | null, TurnHit | null][];
  }

  const focusFire: FocusFire[] = [];
  for (const side of ["yours", "theirs"] as TurnSide[]) {
    for (const target of [0, 1] as const) {
      const pair: [TurnHit | null, TurnHit | null] = [hits[side][0][target], hits[side][1][target]];
      const minPercent = (pair[0]?.minPercent ?? 0) + (pair[1]?.minPercent ?? 0);
      const maxPercent = (pair[0]?.maxPercent ?? 0) + (pair[1]?.maxPercent ?? 0);
      const total = pair.reduce(
        (sum, hit) => sum + (hit ? atRoll(hit.minPercent, hit.maxPercent, roll) : 0),
        0,
      );
      focusFire.push({ side, target, hits: pair, minPercent, maxPercent, kos: total >= 100 });
    }
  }
  const fireOf = (side: TurnSide) => focusFire.filter((fire) => fire.side === side);
  const focus = {
    yours: input.focus?.yours ?? autoFocus(fireOf("yours"), speeds.theirs, trickRoom),
    theirs: input.focus?.theirs ?? autoFocus(fireOf("theirs"), speeds.yours, trickRoom),
  };
  const fakeOut = { yours: input.fakeOut?.yours ?? null, theirs: input.fakeOut?.theirs ?? null };

  // What each Pokémon does: Fake Out, or its best hit on its side's focus.
  const order: TurnActor[] = [];
  for (const side of ["yours", "theirs"] as TurnSide[]) {
    for (const index of [0, 1] as const) {
      const usesFakeOut = fakeOut[side]?.user === index;
      const hit = hits[side][index][focus[side]];
      order.push({
        side,
        index,
        speed: speeds[side][index],
        move: usesFakeOut ? "Fake Out" : (hit?.move ?? null),
        priority: usesFakeOut ? 3 : (hit?.priority ?? 0),
      });
    }
  }
  order.sort(
    (a, b) => b.priority - a.priority || (trickRoom ? a.speed - b.speed : b.speed - a.speed),
  );

  // The turn.
  const hp = { yours: [100, 100], theirs: [100, 100] } as Record<TurnSide, [number, number]>;
  const flinched = new Set<string>();
  const events: TurnEvent[] = [];
  for (const actor of order) {
    const { side, index } = actor;
    const foe = other(side);
    if (hp[side][index] <= 0) {
      events.push({ kind: "fainted-before-moving", side, index });
      continue;
    }
    if (flinched.has(`${side}${index}`)) {
      events.push({ kind: "flinched", side, index });
      continue;
    }
    const attacker = sides[side][index];
    const plan = fakeOut[side];
    if (plan?.user === index) {
      const target = plan.target;
      if (hp[foe][target] <= 0) continue;
      const hit = hitWith(attacker, sides[foe][target], "Fake Out", stage[side][index], field);
      const partner = target === 0 ? 1 : 0;
      const blocked = priorityBlocked(
        attacker,
        sides[foe][target],
        hp[foe][partner] > 0 ? sides[foe][partner] : null,
        field,
      );
      // No damage: a Ghost type (Scrappy hits it, so it flinches).
      if (!hit || hit.maxPercent <= 0 || blocked) {
        events.push({ kind: "fake-out-failed", side, index, target });
        continue;
      }
      const percent = atRoll(hit.minPercent, hit.maxPercent, roll);
      hp[foe][target] -= percent;
      if (!resistsFlinch(attacker, sides[foe][target])) flinched.add(`${foe}${target}`);
      events.push({
        kind: "hit",
        side,
        index,
        move: "Fake Out",
        fakeOut: true,
        targets: [{ index: target, percent, fainted: hp[foe][target] <= 0 }],
      });
      continue;
    }
    // Its focus, else the other one when that's fainted.
    const living = ([0, 1] as const).filter((target) => hp[foe][target] > 0);
    if (living.length === 0) break;
    const target = living.includes(focus[side]) ? focus[side] : living[0];
    const hit = hits[side][index][target];
    if (!hit) continue;
    const second = living.find((t) => t !== target);
    // Dragon Darts: a dart at each when the other can be hit, else both at the target.
    const otherDart =
      hit.splits && second !== undefined
        ? hitWith(attacker, sides[foe][second], hit.move, stage[side][index], field)
        : null;
    const splitsNow = !!otherDart && otherDart.maxPercent > 0;
    const targets = hit.spread || splitsNow ? living : [target];
    const struck = targets.map((t) => {
      const onIt =
        t === target
          ? hit.splits && !splitsNow
            ? hitWith(attacker, sides[foe][t], hit.move, stage[side][index], field, 2)
            : hit
          : (otherDart ?? hitWith(attacker, sides[foe][t], hit.move, stage[side][index], field));
      const percent = onIt ? atRoll(onIt.minPercent, onIt.maxPercent, roll) : 0;
      hp[foe][t] -= percent;
      return { index: t, percent, fainted: hp[foe][t] <= 0 };
    });
    events.push({ kind: "hit", side, index, move: hit.move, targets: struck });
  }

  const left = (side: TurnSide) =>
    hp[side].map((value) => Math.max(0, Math.round(value * 10) / 10)) as [number, number];
  return {
    order,
    focusFire,
    focus,
    events,
    hpLeft: { yours: left("yours"), theirs: left("theirs") },
  };
}
