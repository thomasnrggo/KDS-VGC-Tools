import { TERRAIN_SETTING_ABILITIES, WEATHER_SETTING_ABILITIES } from "@/constants";
import { ITEM_DAMAGE_MODIFIERS } from "@/constants/itemDamageModifiers";
import {
  calculateDamage,
  getMoveFlags,
  isGrounded,
  resolveTypes,
  splitsInDoubles,
} from "@/lib/damage/calculateDamage";
import {
  priorityBlocked,
  resistsFlinch,
  type TurnRoll,
  type TurnSide,
} from "@/lib/damage/doublesTurn";
import { megaFormSpecies, speciesNamesMegaForm, stripMegaSuffix } from "@/lib/species/megaForm";
import { resolveEffectiveAbility } from "@/lib/species/resolveEffectiveAbility";
import { computeBattleStat } from "@/lib/stats/battleStats";
import { calculateFinalStats } from "@/lib/stats/calculateFinalStats";
import { intimidateStage } from "@/lib/threats/analyzeThreats";
import type { DamageCalcOptions, FinalStats, ParsedPokemon } from "@/types";
import type { DamageResult, StatStages } from "@/types/damage";
import { moveEffects, type MoveEffects } from "./moveEffects";

/**
 * The response plan's turn engine (docs/response-plan.md): turn one of a
 * doubles game. `startTurn` puts the four on the field — their abilities,
 * then Mega Evolution — and `playTurn` plays one action each from there, as
 * often as you like. Both are pure.
 *
 * Every move is taken to hit; each hit carries its accuracy and its chance to
 * KO, for the caller to weigh. Not modelled: switching, redirection (Follow
 * Me, Lightning Rod), Commander, Wide Guard, screens other than Aurora Veil,
 * status, critical hits, chance effects, and what happens at the end of the
 * turn (Leftovers, sand).
 */

export type Slot = 0 | 1;
export type Pair = [ParsedPokemon, ParsedPokemon];

/** What one Pokémon does this turn: one thing, so an illegal turn can't be written. */
export type Action =
  /** `target` is the foe it aims at; a spread move hits both. */
  | { kind: "attack"; move: string; target: Slot }
  | { kind: "fakeOut"; target: Slot }
  | { kind: "protect" }
  | { kind: "tailwind" }
  | { kind: "trickRoom" }
  | { kind: "auroraVeil" }
  /** Something this engine doesn't play (Follow Me, Encore), or nothing. */
  | { kind: "wait" };

export interface TurnField {
  weather?: DamageCalcOptions["weather"];
  terrain?: DamageCalcOptions["terrain"];
  gravity?: boolean;
  trickRoom?: boolean;
  tailwind: { yours: boolean; theirs: boolean };
  auroraVeil: { yours: boolean; theirs: boolean };
}

export type BlockReason = "protect" | "priority" | "immune" | "missed" | "unknown";
export type FailReason =
  "charging" | "no-terrain" | "target-not-attacking" | "no-snow" | "already-up";

export interface HitTarget {
  /** Usually the other side's; its own partner's for Earthquake. */
  side: TurnSide;
  index: Slot;
  /** HP it lost, in % of its max. */
  percent: number;
  fainted: boolean;
  /** 0–1. */
  accuracy: number;
  /** 0–1: the share of damage rolls that KO it from where it stood, times the accuracy. */
  koChance: number;
  /** Why it took nothing. */
  blocked?: BlockReason;
  /** What kept it from fainting, or took the hit. */
  saved?: "Focus Sash" | "Sturdy" | "Disguise";
}

/** Something that happened, in order. `side` and `index` say who did it, or whom it happened to. */
export type ResponseEvent = { side: TurnSide; index: Slot } & (
  | { kind: "mega" }
  | { kind: "weather"; weather: NonNullable<TurnField["weather"]>; replaced?: TurnField["weather"] }
  | { kind: "terrain"; terrain: NonNullable<TurnField["terrain"]>; replaced?: TurnField["terrain"] }
  | { kind: "intimidate" }
  | { kind: "item"; item: string }
  | { kind: "hit"; move: string; targets: HitTarget[] }
  | { kind: "protect" | "tailwind" | "auroraVeil" }
  /** `on` is false when it ended one already up. */
  | { kind: "trickRoom"; on: boolean }
  | { kind: "failed"; move: string; reason: FailReason }
  | { kind: "recoil"; percent: number; fainted: boolean }
  | { kind: "flinched" | "fainted-before-moving" }
);

interface Battler {
  side: TurnSide;
  index: Slot;
  /** As it stands: base or Mega form, without its item once that's used. */
  mon: ParsedPokemon;
  hp: number;
  stages: StatStages;
  itemUsed: boolean;
  disguiseBroken: boolean;
}

/** The four on the field, before anyone moves. Reuse it for every set of actions. */
export interface TurnStart {
  battlers: Battler[];
  field: TurnField;
  events: ResponseEvent[];
}

export interface StartInput {
  yours: Pair;
  theirs: Pair;
  /** What's up before they come in. */
  field?: Partial<TurnField>;
  /** Which of each two Mega Evolves; null for neither. Omitted: the first that can. */
  mega?: { yours?: Slot | null; theirs?: Slot | null };
}

export interface PlayOptions {
  /** The damage roll each side's hits count at; "medium" when omitted. */
  roll?: { yours?: TurnRoll; theirs?: TurnRoll };
  /** Share one between calls on the same Pokémon to calculate each hit once. */
  cache?: DamageCache;
  /** Whose attacks miss — to weigh a Zap Cannon's two outcomes. */
  misses?: { side: TurnSide; index: Slot }[];
}

export interface PlayedTurn {
  /** What happened on entry, then in the turn. */
  events: ResponseEvent[];
  /** HP left (%) per side; 0 is fainted. */
  hpLeft: { yours: [number, number]; theirs: [number, number] };
  field: TurnField;
  /** Speeds as the next turn starts (Tailwind, Unburden and drops included). */
  speeds: { yours: [number, number]; theirs: [number, number] };
}

export type DamageCache = Map<string, DamageResult | null>;

const SIDES: TurnSide[] = ["yours", "theirs"];
const other = (side: TurnSide): TurnSide => (side === "yours" ? "theirs" : "yours");
const clampStage = (stage: number) => Math.max(-6, Math.min(6, stage));

/* ---------- What we know about a Pokémon, worked out once ---------- */

interface MonInfo {
  id: number;
  ability: string;
  types: string[];
  stats: FinalStats | null;
  maxHp: number;
}

const infoCache = new WeakMap<ParsedPokemon, MonInfo>();
let nextId = 0;

function info(mon: ParsedPokemon): MonInfo {
  let known = infoCache.get(mon);
  if (!known) {
    const stats = calculateFinalStats(mon) ?? null;
    known = {
      id: nextId++,
      ability: (resolveEffectiveAbility(mon.species, mon.item, mon.ability) ?? "").replace(
        /’/g,
        "'",
      ),
      types: resolveTypes(mon.species, mon.item) ?? [],
      stats,
      maxHp: stats?.hp ?? 100,
    };
    infoCache.set(mon, known);
  }
  return known;
}

const abilityOf = (battler: Battler) => info(battler.mon).ability;

/** A memo keyed by the Pokémon object, so each form stays one object (and one cache id). */
function perMon(make: (mon: ParsedPokemon) => ParsedPokemon) {
  const made = new WeakMap<ParsedPokemon, ParsedPokemon>();
  return (mon: ParsedPokemon) => {
    let result = made.get(mon);
    if (!result) made.set(mon, (result = make(mon)));
    return result;
  };
}

const canMega = (mon: ParsedPokemon) => megaFormSpecies(mon.species, mon.item) !== null;

/** Before it Mega Evolves. The rest of the app reads the Mega from the stone, so the stone goes. */
const baseForm = perMon((mon) => {
  if (!canMega(mon)) return mon;
  // A paste that names the Mega ("Manectric-Mega") may list the Mega's ability: we don't know the base's.
  const listsMegaAbility =
    speciesNamesMegaForm(mon.species) && mon.ability?.replace(/’/g, "'") === info(mon).ability;
  return {
    ...mon,
    species: stripMegaSuffix(mon.species),
    item: undefined,
    ability: listsMegaAbility ? undefined : mon.ability,
  };
});

const withoutItem = perMon((mon) => ({ ...mon, item: undefined }));

/* ---------- Speed and order ---------- */

function speedOf(battler: Battler, field: TurnField): number {
  const { stats, types, ability } = info(battler.mon);
  if (!stats) return 0;
  return computeBattleStat("spe", {
    stats,
    stages: battler.stages,
    item: battler.mon.item,
    ability,
    types,
    statused: false,
    paralyzed: false,
    weather: field.weather,
    terrain: field.terrain,
    tailwind: field.tailwind[battler.side],
    abilityActive: battler.itemUsed, // Unburden
  }).value;
}

/** Fastest first (slowest in Trick Room). A tie goes against you: `tieFirst` is the side it favors. */
function bySpeed(a: Battler, b: Battler, field: TurnField, tieFirst: TurnSide): number {
  const difference = speedOf(b, field) - speedOf(a, field);
  if (difference !== 0) return field.trickRoom ? -difference : difference;
  if (a.side !== b.side) return a.side === tieFirst ? -1 : 1;
  return a.index - b.index;
}

/* ---------- Coming in ---------- */

const SEEDS: Record<string, { terrain: TurnField["terrain"]; stat: "def" | "spd" }> = {
  "Electric Seed": { terrain: "Electric", stat: "def" },
  "Grassy Seed": { terrain: "Grassy", stat: "def" },
  "Psychic Seed": { terrain: "Psychic", stat: "spd" },
  "Misty Seed": { terrain: "Misty", stat: "spd" },
};

function spendItem(battler: Battler, events: ResponseEvent[]) {
  events.push({
    kind: "item",
    side: battler.side,
    index: battler.index,
    item: battler.mon.item ?? "",
  });
  battler.mon = withoutItem(battler.mon);
  battler.itemUsed = true;
}

/** White Herb undoes its holder's drops, once. */
function restoreDrops(battler: Battler, events: ResponseEvent[]) {
  if (battler.mon.item !== "White Herb") return;
  const drops = Object.entries(battler.stages).filter(([, stage]) => stage < 0);
  if (drops.length === 0) return;
  for (const [stat] of drops) battler.stages[stat as keyof StatStages] = 0;
  spendItem(battler, events);
}

function raise(battler: Battler, stat: keyof StatStages, by: number) {
  battler.stages[stat] = clampStage((battler.stages[stat] ?? 0) + by);
}

function spendSeeds(battlers: Battler[], field: TurnField, events: ResponseEvent[]) {
  for (const battler of battlers) {
    const seed = SEEDS[battler.mon.item ?? ""];
    if (!seed || seed.terrain !== field.terrain) continue;
    raise(battler, seed.stat, abilityOf(battler) === "Contrary" ? -1 : 1);
    spendItem(battler, events);
  }
}

/** What its ability does as it comes in, or as it Mega Evolves. */
function enter(battler: Battler, battlers: Battler[], field: TurnField, events: ResponseEvent[]) {
  const { side, index } = battler;
  const ability = abilityOf(battler);
  const weather = WEATHER_SETTING_ABILITIES[ability];
  if (weather && weather !== field.weather) {
    events.push({ kind: "weather", side, index, weather, replaced: field.weather });
    field.weather = weather;
  }
  const terrain = TERRAIN_SETTING_ABILITIES[ability];
  if (terrain && terrain !== field.terrain) {
    events.push({ kind: "terrain", side, index, terrain, replaced: field.terrain });
    field.terrain = terrain;
    spendSeeds(battlers, field, events);
  }
  if (ability === "Intimidate") {
    events.push({ kind: "intimidate", side, index });
    for (const foe of battlers.filter((b) => b.side !== side)) {
      // White Herb takes the drop, then undoes it (which starts Unburden).
      const holder = foe.mon.item === "White Herb" ? withoutItem(foe.mon) : foe.mon;
      const by = intimidateStage(holder, battler.mon);
      if (by === 0) continue;
      raise(foe, "atk", by);
      if (by < 0 && abilityOf(foe) === "Competitive") raise(foe, "spa", 2);
      restoreDrops(foe, events);
    }
  }
}

function megaSlot(pair: Pair, choice: Slot | null | undefined): Slot | null {
  if (choice === null) return null;
  if (choice === undefined) return canMega(pair[0]) ? 0 : canMega(pair[1]) ? 1 : null;
  if (!canMega(pair[choice])) throw new Error(`${pair[choice].species} can't Mega Evolve`);
  return choice;
}

/**
 * Both sides' leads come in: their abilities from fastest to slowest, then
 * each side's Mega Evolution the same way — so of two weathers, the slower
 * one's stays. At most one Mega a side. The Mega order goes by Speed before
 * evolving.
 */
export function startTurn({ yours, theirs, field: before, mega }: StartInput): TurnStart {
  const pairs = { yours, theirs };
  const field: TurnField = {
    ...before,
    tailwind: { yours: false, theirs: false, ...before?.tailwind },
    auroraVeil: { yours: false, theirs: false, ...before?.auroraVeil },
  };
  const events: ResponseEvent[] = [];
  const battlers = SIDES.flatMap((side) =>
    ([0, 1] as const).map((index): Battler => {
      const mon = baseForm(pairs[side][index]);
      return {
        side,
        index,
        mon,
        hp: info(mon).maxHp,
        stages: {},
        itemUsed: false,
        disguiseBroken: false,
      };
    }),
  );
  // On a tie yours goes first, so theirs (the last) stays.
  const inOrder = (list: Battler[]) => [...list].sort((a, b) => bySpeed(a, b, field, "yours"));

  spendSeeds(battlers, field, events);
  for (const battler of inOrder(battlers)) enter(battler, battlers, field, events);

  const slots = { yours: megaSlot(yours, mega?.yours), theirs: megaSlot(theirs, mega?.theirs) };
  for (const battler of inOrder(battlers.filter((b) => slots[b.side] === b.index))) {
    battler.mon = pairs[battler.side][battler.index];
    events.push({ kind: "mega", side: battler.side, index: battler.index });
    enter(battler, battlers, field, events);
  }
  return { battlers, field, events };
}

/* ---------- The turn ---------- */

const PROTECT_MOVES = new Set([
  "protect",
  "detect",
  "spiky-shield",
  "kings-shield",
  "baneful-bunker",
  "silk-trap",
  "burning-bulwark",
  "obstruct",
]);

const FIELD_MOVES: Record<"tailwind" | "trickRoom" | "auroraVeil", string> = {
  tailwind: "tailwind",
  trickRoom: "trick-room",
  auroraVeil: "aurora-veil",
};

/** The move an action uses, if this Pokémon has it and can use it; null otherwise. */
export function actionMove(mon: ParsedPokemon, action: Action): string | null {
  if (action.kind === "wait") return null;
  const wanted = (key: string | undefined) =>
    key !== undefined &&
    (action.kind === "attack"
      ? key === moveEffects(action.move)?.key
      : action.kind === "fakeOut"
        ? key === "fake-out"
        : action.kind === "protect"
          ? PROTECT_MOVES.has(key)
          : key === FIELD_MOVES[action.kind]);
  const move = (mon.moves ?? []).find((name) => wanted(moveEffects(name)?.key));
  const data = move ? moveEffects(move)?.data : undefined;
  if (!move || !data) return null;
  if (data.category === "Status" && (action.kind === "attack" || mon.item === "Assault Vest")) {
    return null;
  }
  return move;
}

/** What a Pokémon that does nothing we play "uses". */
const NO_MOVE: MoveEffects = {
  key: "",
  data: { power: null, type: "Normal", category: "Status" },
  hitsPartner: false,
  charges: false,
  needsAttackingTarget: false,
  needsTerrain: false,
  endsTerrain: false,
  ignoresProtect: false,
  usesOwnHp: false,
  hpCost: 0,
};

interface Turn {
  battlers: Battler[];
  field: TurnField;
  events: ResponseEvent[];
  roll: { yours: TurnRoll; theirs: TurnRoll };
  cache: DamageCache;
  misses: { side: TurnSide; index: Slot }[];
  protectedOnes: Set<Battler>;
  flinched: Set<Battler>;
  /** Still to move, each with what it will do. */
  pending: PendingAction[];
}

interface PendingAction {
  user: Battler;
  action: Action;
  effects: MoveEffects;
  priority: number;
}

function priorityOf(user: Battler, { key, data }: MoveEffects, field: TurnField): number {
  const ability = abilityOf(user);
  const { types, maxHp } = info(user.mon);
  let priority = getMoveFlags(key).priority ?? 0;
  if (
    key === "grassy-glide" &&
    field.terrain === "Grassy" &&
    isGrounded(types, ability, user.mon.item, field.gravity)
  ) {
    priority += 1;
  }
  if (ability === "Prankster" && data.category === "Status") priority += 1;
  if (ability === "Gale Wings" && data.type === "Flying" && user.hp === maxHp) priority += 1;
  return priority;
}

function accuracyOf(
  user: Battler,
  target: Battler,
  effects: MoveEffects,
  field: TurnField,
): number {
  const own = abilityOf(user);
  if (own === "No Guard" || abilityOf(target) === "No Guard") return 1;
  const text = effects.data.shortDesc ?? "";
  if (field.weather === "Snow" && /can't miss in snow/i.test(text)) return 1;
  if (field.weather === "Rain" && /can't miss in rain|rain: can't miss/i.test(text)) return 1;
  let accuracy = effects.data.accuracy ?? 100;
  if (field.weather === "Sun" && (effects.key === "thunder" || effects.key === "hurricane")) {
    accuracy = 50;
  }
  if (own === "Compound Eyes") accuracy *= 1.3;
  if (own === "Hustle" && effects.data.category === "Physical") accuracy *= 0.8;
  return Math.min(1, accuracy / 100);
}

const STAT_KEYS = ["atk", "def", "spa", "spd", "spe"] as const;
const stagesKey = (stages: StatStages) => STAT_KEYS.map((stat) => stages[stat] ?? 0).join("");

/** One hit's damage, from the cache when the same one was calculated before. */
function damageOf(
  turn: Turn,
  user: Battler,
  target: Battler,
  effects: MoveEffects,
  { spread = false, hits, targetMon = target.mon }: DamageExtras = {},
): DamageResult | null {
  const { field, battlers } = turn;
  const isFoe = user.side !== target.side;
  const standing = battlers.filter((battler) => battler.hp > 0);
  const fairyAura = standing.some((battler) => abilityOf(battler) === "Fairy Aura");
  const friendGuard = standing.some(
    (battler) =>
      battler.side === target.side && battler !== target && abilityOf(battler) === "Friend Guard",
  );
  const auroraVeil = isFoe && field.auroraVeil[target.side] && abilityOf(user) !== "Infiltrator";
  const isProtected = turn.protectedOnes.has(target) && !effects.ignoresProtect;
  const isFull = target.hp === info(target.mon).maxHp;
  const ownHp = effects.usesOwnHp ? (user.hp / info(user.mon).maxHp) * 100 : 100;
  const key = [
    info(user.mon).id,
    info(targetMon).id,
    effects.key,
    field.weather,
    field.terrain,
    stagesKey(user.stages),
    stagesKey(target.stages),
    ownHp,
    hits,
    Number(spread) +
      2 * Number(fairyAura) +
      4 * Number(friendGuard) +
      8 * Number(auroraVeil) +
      16 * Number(isProtected) +
      32 * Number(isFull) +
      64 * Number(!!field.gravity),
  ].join("|");
  const known = turn.cache.get(key);
  if (known !== undefined) return known;
  const result = calculateDamage(user.mon, targetMon, effects.key, {
    weather: field.weather,
    terrain: field.terrain,
    gravity: field.gravity,
    fairyAura,
    defenderFriendGuard: friendGuard,
    defenderScreens: auroraVeil ? { auroraVeil } : undefined,
    defenderProtected: isProtected,
    attackerStages: user.stages,
    defenderStages: target.stages,
    attackerCurrentHpPercent: ownHp,
    // Only "at full HP or not" changes the damage (Multiscale).
    defenderCurrentHpPercent: isFull ? 100 : 99,
    attackerHitsMultipleTargets: spread,
    isDoublesFormat: true,
    hits,
  });
  turn.cache.set(key, result);
  return result;
}

interface DamageExtras {
  spread?: boolean;
  hits?: number;
  /** The target as another object — to see what its berry did. */
  targetMon?: ParsedPokemon;
}

function rollOf(rolls: number[], roll: TurnRoll): number {
  return rolls[roll === "low" ? 0 : roll === "high" ? rolls.length - 1 : rolls.length >> 1];
}

/** Why a move does nothing to a target, or null. */
function blockReason(
  turn: Turn,
  { user, effects, priority }: PendingAction,
  target: Battler,
  result: DamageResult | null,
): BlockReason | null {
  if (!result) return "unknown";
  if (turn.misses.some((m) => m.side === user.side && m.index === user.index)) return "missed";
  if (target.side !== user.side && priority > 0) {
    const partner = turn.battlers.find((b) => b.side === target.side && b !== target && b.hp > 0);
    if (priorityBlocked(user.mon, target.mon, partner?.mon ?? null, turn.field)) return "priority";
  }
  if (result.rolls[result.rolls.length - 1] > 0) return null;
  return turn.protectedOnes.has(target) && !effects.ignoresProtect ? "protect" : "immune";
}

/** Takes one hit off `target`: Focus Sash, Sturdy, Disguise and berries included. */
function strike(
  turn: Turn,
  pending: PendingAction,
  target: Battler,
  extras: DamageExtras,
): { hit: HitTarget; dealt: number } {
  const { user, effects } = pending;
  const { maxHp, ability } = info(target.mon);
  const result = damageOf(turn, user, target, effects, extras);
  const hit: HitTarget = {
    side: target.side,
    index: target.index,
    percent: 0,
    fainted: false,
    accuracy: accuracyOf(user, target, effects, turn.field),
    koChance: 0,
  };
  const blocked = blockReason(turn, pending, target, result);
  if (blocked || !result) return { hit: { ...hit, blocked: blocked ?? "unknown" }, dealt: 0 };

  const ignoresAbility = abilityOf(user) === "Mold Breaker";
  let damage = rollOf(result.rolls, turn.roll[user.side]);
  if (ability === "Disguise" && !target.disguiseBroken && !ignoresAbility) {
    target.disguiseBroken = true;
    damage = Math.floor(maxHp / 8);
    hit.saved = "Disguise";
  } else {
    // One hit from full HP leaves 1; a second hit of the same move doesn't.
    const saver =
      target.hp === maxHp && result.hitCount === 1
        ? target.mon.item === "Focus Sash"
          ? "Focus Sash"
          : ability === "Sturdy" && !ignoresAbility
            ? "Sturdy"
            : null
        : null;
    if (!saver) {
      const kos = result.rolls.filter((value) => value >= target.hp).length;
      hit.koChance = (kos / result.rolls.length) * hit.accuracy;
    } else if (damage >= target.hp) {
      damage = target.hp - 1;
      hit.saved = saver;
    }
  }
  const dealt = Math.min(damage, target.hp);
  const usedBerry = halvedByBerry(turn, pending, target, extras, result);
  target.hp -= dealt;
  hit.percent = percentOf(dealt, maxHp);
  hit.fainted = target.hp <= 0;
  if (hit.saved === "Focus Sash" || usedBerry) spendItem(target, turn.events);
  return { hit, dealt };
}

/** Whether the target's type-resist berry halved this hit (so it's eaten). */
function halvedByBerry(
  turn: Turn,
  { user, effects }: PendingAction,
  target: Battler,
  extras: DamageExtras,
  result: DamageResult,
): boolean {
  const item = target.mon.item;
  if (!item?.endsWith("Berry") || !ITEM_DAMAGE_MODIFIERS[item]?.defender) return false;
  const bare = damageOf(turn, user, target, effects, {
    ...extras,
    targetMon: withoutItem(target.mon),
  });
  return !!bare && bare.rolls[0] > result.rolls[0];
}

const percentOf = (hp: number, maxHp: number) => Math.round((hp / maxHp) * 1000) / 10;

/** Sitrus Berry: back a quarter once at half HP or less. */
function eatSitrus(battler: Battler, events: ResponseEvent[]) {
  const { maxHp } = info(battler.mon);
  if (battler.mon.item !== "Sitrus Berry" || battler.hp <= 0 || battler.hp > maxHp / 2) return;
  battler.hp = Math.min(maxHp, battler.hp + Math.floor(maxHp / 4));
  spendItem(battler, events);
}

/** Abilities whose holder's stats a foe can't lower. */
const KEEPS_STATS = new Set(["Clear Body", "White Smoke", "Full Metal Body", "Mirror Armor"]);

function changeStages(
  battler: Battler,
  changes: StatStages,
  by: "self" | "foe",
  events: ResponseEvent[],
) {
  const ability = abilityOf(battler);
  if (by === "foe") {
    const { item } = battler.mon;
    if (KEEPS_STATS.has(ability) || ability === "Shield Dust") return;
    if (item === "Clear Amulet" || item === "Covert Cloak") return;
  }
  const factor = ability === "Contrary" ? -1 : ability === "Simple" ? 2 : 1;
  for (const [stat, stage] of Object.entries(changes)) {
    raise(battler, stat as keyof StatStages, stage * factor);
  }
  if (by === "foe" && ability === "Defiant") raise(battler, "atk", 2);
  if (by === "foe" && ability === "Competitive") raise(battler, "spa", 2);
  restoreDrops(battler, events);
}

/** What the move costs its user: recoil, Life Orb, Explosion. */
function payCost(turn: Turn, user: Battler, effects: MoveEffects, dealt: number) {
  const { maxHp, ability } = info(user.mon);
  let cost = Math.ceil(maxHp * effects.hpCost);
  if (ability === "Magic Guard" && effects.hpCost < 1) cost = 0;
  if (dealt > 0 && ability !== "Magic Guard") {
    if (effects.data.recoilFraction && ability !== "Rock Head") {
      cost += Math.max(1, Math.floor(dealt * effects.data.recoilFraction));
    }
    const sheerForce = ability === "Sheer Force" && getMoveFlags(effects.key).secondary;
    if (user.mon.item === "Life Orb" && !sheerForce) cost += Math.max(1, Math.floor(maxHp / 10));
  }
  if (cost === 0) return;
  cost = Math.min(cost, user.hp);
  user.hp -= cost;
  turn.events.push({
    kind: "recoil",
    side: user.side,
    index: user.index,
    percent: percentOf(cost, maxHp),
    fainted: user.hp <= 0,
  });
}

/** Whether a charge move has to spend this turn charging. Power Herb skips it, once. */
function mustCharge(turn: Turn, user: Battler, effects: MoveEffects): boolean {
  if (!effects.charges) return false;
  const weather = abilityOf(user) === "Mega Sol" ? "Sun" : turn.field.weather;
  if (effects.chargesNotIn && weather === effects.chargesNotIn) return false;
  if (user.mon.item !== "Power Herb") return true;
  spendItem(user, turn.events);
  return false;
}

function attack(turn: Turn, pending: PendingAction, aim: Slot) {
  const { user, effects } = pending;
  const { side, index } = user;
  const { battlers, events, field } = turn;
  const move = effects.data.name ?? effects.key;
  const standing = (side: TurnSide) => battlers.filter((b) => b.side === side && b.hp > 0);
  const foes = standing(other(side));
  if (foes.length === 0) return;
  // Its target, else the other one when that's fainted.
  const target = foes.find((foe) => foe.index === aim) ?? foes[0];

  if (mustCharge(turn, user, effects)) {
    events.push({ kind: "failed", side, index, move, reason: "charging" });
    return;
  }
  if (effects.needsTerrain && !field.terrain) {
    events.push({ kind: "failed", side, index, move, reason: "no-terrain" });
    return;
  }
  if (effects.needsAttackingTarget) {
    const next = turn.pending.find((p) => p.user === target);
    if (!next || next.effects.data.category === "Status") {
      events.push({ kind: "failed", side, index, move, reason: "target-not-attacking" });
      return;
    }
  }

  const isSpread =
    !!effects.data.isSpread ||
    (effects.key === "expanding-force" &&
      field.terrain === "Psychic" &&
      isGrounded(info(user.mon).types, abilityOf(user), user.mon.item, field.gravity));
  const partner = effects.hitsPartner
    ? standing(side).filter((b) => b !== user && abilityOf(b) !== "Telepathy")
    : [];
  let targets = isSpread ? [...foes, ...partner] : [target];
  let extras: DamageExtras = { spread: targets.length > 1 };
  if (splitsInDoubles(effects.key)) {
    // Dragon Darts: one at each foe it can hit, else both at one.
    const canHit = foes.filter(
      (foe) => !blockReason(turn, pending, foe, damageOf(turn, user, foe, effects, { hits: 1 })),
    );
    targets = canHit.length === 2 ? foes : canHit.length === 1 ? canHit : [target];
    extras = { hits: targets.length === 2 ? 1 : 2 };
  }

  // The hit goes in the list before what it sets off (a berry, a Focus Sash).
  const event: ResponseEvent & { kind: "hit" } = { kind: "hit", side, index, move, targets: [] };
  events.push(event);
  let total = 0;
  for (const struck of targets) {
    const { hit, dealt } = strike(turn, pending, struck, extras);
    event.targets.push(hit);
    total += dealt;
    if (dealt === 0 || struck.hp <= 0) continue;
    if (effects.key === "fake-out" && !resistsFlinch(user.mon, struck.mon)) {
      turn.flinched.add(struck);
    }
    if (effects.targetStages && hit.saved !== "Disguise" && abilityOf(user) !== "Sheer Force") {
      changeStages(struck, effects.targetStages, struck.side === side ? "self" : "foe", events);
    }
    eatSitrus(struck, events);
  }
  if (total > 0 && effects.endsTerrain) field.terrain = undefined;
  if (total > 0 && effects.selfStages) changeStages(user, effects.selfStages, "self", events);
  payCost(turn, user, effects, total);
  eatSitrus(user, events);
}

function act(turn: Turn, pending: PendingAction) {
  const { user, action, effects } = pending;
  const { side, index } = user;
  const { field, events } = turn;
  const fail = (reason: FailReason) =>
    events.push({ kind: "failed", side, index, move: effects.data.name ?? effects.key, reason });
  switch (action.kind) {
    case "wait":
      return;
    case "attack":
    case "fakeOut":
      attack(turn, pending, action.target);
      return;
    case "protect":
      turn.protectedOnes.add(user);
      events.push({ kind: "protect", side, index });
      return;
    case "trickRoom":
      field.trickRoom = !field.trickRoom;
      events.push({ kind: "trickRoom", side, index, on: field.trickRoom });
      return;
    case "auroraVeil":
      if (field.weather !== "Snow") {
        fail("no-snow");
        return;
      }
    // falls through: both set something on the user's side, once
    case "tailwind":
      if (field[action.kind][side]) {
        fail("already-up");
        return;
      }
      field[action.kind][side] = true;
      events.push({ kind: action.kind, side, index });
  }
}

/**
 * Plays the turn from `start`: priority, then Speed — looked up again after
 * every move, so a Tailwind or an Icy Wind counts for whoever hasn't moved.
 * Throws when a Pokémon doesn't have the move its action needs.
 */
export function playTurn(
  start: TurnStart,
  actions: { yours: [Action, Action]; theirs: [Action, Action] },
  { roll, cache = new Map(), misses = [] }: PlayOptions = {},
): PlayedTurn {
  const battlers = start.battlers.map((battler) => ({ ...battler, stages: { ...battler.stages } }));
  const field: TurnField = {
    ...start.field,
    tailwind: { ...start.field.tailwind },
    auroraVeil: { ...start.field.auroraVeil },
  };
  const turn: Turn = {
    battlers,
    field,
    events: [...start.events],
    roll: { yours: roll?.yours ?? "medium", theirs: roll?.theirs ?? "medium" },
    cache,
    misses,
    protectedOnes: new Set(),
    flinched: new Set(),
    pending: battlers.map((user) => {
      const action = actions[user.side][user.index];
      const move = actionMove(user.mon, action);
      const effects = move ? moveEffects(move) : action.kind === "wait" ? NO_MOVE : null;
      if (!effects) {
        const what = action.kind === "attack" ? action.move : action.kind;
        throw new Error(`${user.mon.species} can't use ${what}`);
      }
      return { user, action, effects, priority: priorityOf(user, effects, field) };
    }),
  };

  while (turn.pending.length > 0) {
    // On a tie theirs moves first.
    turn.pending.sort(
      (a, b) => b.priority - a.priority || bySpeed(a.user, b.user, field, "theirs"),
    );
    const next = turn.pending.shift()!;
    const { side, index } = next.user;
    if (next.user.hp <= 0) turn.events.push({ kind: "fainted-before-moving", side, index });
    else if (turn.flinched.has(next.user)) turn.events.push({ kind: "flinched", side, index });
    else act(turn, next);
  }

  const perSide = <T>(read: (battler: Battler) => T) => ({
    yours: [read(battlers[0]), read(battlers[1])] as [T, T],
    theirs: [read(battlers[2]), read(battlers[3])] as [T, T],
  });
  return {
    events: turn.events,
    hpLeft: perSide((battler) => percentOf(Math.max(0, battler.hp), info(battler.mon).maxHp)),
    field,
    speeds: perSide((battler) => speedOf(battler, field)),
  };
}

/** One hit as it would land before anyone has moved. */
export interface HitPreview {
  move: string;
  /** % of the target's max HP. */
  min: number;
  max: number;
  /** 0–1. */
  accuracy: number;
  priority: number;
  spread: boolean;
  /** The user's move goes before the target's, if the target uses a move of normal priority. */
  first: boolean;
}

/**
 * What `move` would do from the start of the turn, or null when it does
 * nothing to that target (or has to charge). A spread move counts at ×0.75.
 */
export function previewHit(
  start: TurnStart,
  from: { side: TurnSide; index: Slot },
  aim: Slot,
  move: string,
  cache: DamageCache = new Map(),
): HitPreview | null {
  const effects = moveEffects(move);
  const at = (side: TurnSide, index: Slot) =>
    start.battlers.find((battler) => battler.side === side && battler.index === index)!;
  const user = at(from.side, from.index);
  const target = at(other(from.side), aim);
  if (!effects || effects.data.category === "Status") return null;
  const turn: Turn = {
    ...start,
    events: [],
    roll: { yours: "medium", theirs: "medium" },
    cache,
    misses: [],
    protectedOnes: new Set(),
    flinched: new Set(),
    pending: [],
  };
  const { field } = start;
  if (effects.needsTerrain && !field.terrain) return null;
  const charged =
    !effects.charges ||
    user.mon.item === "Power Herb" ||
    (!!effects.chargesNotIn &&
      effects.chargesNotIn === (abilityOf(user) === "Mega Sol" ? "Sun" : field.weather));
  const spread = !!effects.data.isSpread;
  const result = damageOf(turn, user, target, effects, {
    spread,
    hits: splitsInDoubles(effects.key) ? 1 : undefined,
  });
  const priority = priorityOf(user, effects, field);
  const action: Action = { kind: "attack", move, target: aim };
  if (!charged || blockReason(turn, { user, action, effects, priority }, target, result)) {
    return null;
  }
  return {
    move: effects.data.name ?? move,
    min: result!.minPercent,
    max: result!.maxPercent,
    accuracy: accuracyOf(user, target, effects, field),
    priority,
    spread,
    first: priority > 0 || (priority === 0 && bySpeed(user, target, field, "theirs") < 0),
  };
}

/** A start's Speeds, before anyone moves. */
export function startSpeeds(start: TurnStart): PlayedTurn["speeds"] {
  const [a, b, c, d] = start.battlers.map((battler) => speedOf(battler, start.field));
  return { yours: [a, b], theirs: [c, d] };
}
