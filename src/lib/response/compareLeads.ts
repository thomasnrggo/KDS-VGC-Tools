import type { TurnSide } from "@/lib/damage/doublesTurn";
import { megaFormSpecies } from "@/lib/species/megaForm";
import type { ParsedPokemon } from "@/types";
import { moveEffects } from "./moveEffects";
import {
  actionMove,
  playTurn,
  previewHit,
  startTurn,
  type Action,
  type DamageCache,
  type HitPreview,
  type Pair,
  type PlayedTurn,
  type Slot,
  type TurnStart,
} from "./playTurn";

/**
 * Every lead of yours against every lead of theirs, one turn each
 * (docs/response-plan.md). Scores run from about −1 (you lose both) to 1
 * (they do).
 */

export type Actions = [Action, Action];
/** Two indexes into a team. */
export type LeadSlots = [number, number];

export interface Lead {
  slots: LeadSlots;
  /** Which one Mega Evolves on turn one (an index into the team), or null. */
  mega: number | null;
}

/** Your turn against one of their leads. */
export interface LeadMatchup {
  theirs: Lead;
  /** Your best turn's score: half its average over their replies, half its worst. */
  score: number;
  /** What you do. */
  yours: Actions;
  /** Their reply that's worst for you, and how that turn goes. */
  reply: Actions;
  turn: PlayedTurn;
  /** Their Tailwind or Trick Room in this lead, and whether your turn keeps it from going up. */
  speedControl: { kind: "tailwind" | "trickRoom"; by: number; stopped: boolean }[];
}

export interface LeadResult extends Lead {
  /** One for each of their leads, worst for you first. */
  matchups: LeadMatchup[];
  average: number;
  /** The average of the WORST_LEADS worst. */
  worst: number;
  /** Half the average, half the worst. */
  score: number;
}

/** How much it's worth to leave the turn winning every duel still on the field (see duelEdge). */
const DUEL_VALUE = 0.5;
/** What a side's Aurora Veil and Tailwind are worth past next turn: they last, for the back too. */
const VEIL_VALUE = 0.25;
const TAILWIND_VALUE = 0.2;
/** A Pokémon at 1 HP still counts for this much: it moves and takes a hit. */
const ALIVE_VALUE = 0.5;
/** Below this accuracy, a miss is played out instead of only weighed. */
const RISKY_ACCURACY = 0.85;
/** Turns kept per side once the hopeless ones are out. */
const KEPT_TURNS = 6;
/** How many of their leads "the worst" averages. */
export const WORST_LEADS = 3;
/** How much the average counts next to the worst case, for a turn and for a lead. */
const AVERAGE_WEIGHT = 0.5;

const SLOTS = [0, 1] as const;
const SIDES = ["yours", "theirs"] as const;
const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const mix = (mean: number, worst: number) => AVERAGE_WEIGHT * mean + (1 - AVERAGE_WEIGHT) * worst;

export const isMegaHolder = (mon: ParsedPokemon) => megaFormSpecies(mon.species, mon.item) !== null;

/** Every pair of a team's Pokémon, once for each Mega it could bring. */
export function leadsOf(team: ParsedPokemon[], { saveMega }: { saveMega: boolean }): Lead[] {
  const usable = team.flatMap((mon, index) => (mon.species && mon.moves?.length ? [index] : []));
  const holders = usable.filter((index) => isMegaHolder(team[index]));
  return usable.flatMap((a, at) =>
    usable.slice(at + 1).flatMap((b): Lead[] => {
      const slots: LeadSlots = [a, b];
      const own = slots.filter((index) => holders.includes(index));
      if (own.length === 0) return [{ slots, mega: null }];
      // Keeping the Mega for one in the back is a choice of its own.
      const later = saveMega && holders.length > own.length;
      return [...own, ...(later ? [null] : [])].map((mega) => ({ slots, mega }));
    }),
  );
}

const pairOf = (team: ParsedPokemon[], { slots }: Lead): Pair => [team[slots[0]], team[slots[1]]];
const megaSlot = ({ slots, mega }: Lead): Slot | null =>
  mega === null ? null : slots[0] === mega ? 0 : 1;

/** Both leads on the field, before anyone moves. */
export function startLeads(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  yours: Lead,
  theirs: Lead,
): TurnStart {
  return startTurn({
    yours: pairOf(team, yours),
    theirs: pairOf(opponent, theirs),
    mega: { yours: megaSlot(yours), theirs: megaSlot(theirs) },
  });
}

/* ---------- What's worth doing ---------- */

interface Option {
  action: Action;
  /** What it does to each of the other side, in expected % (at most 100). */
  damage: [number, number];
}

const expected = (hit: HitPreview | null) =>
  hit ? Math.min(100, (hit.min + hit.max) / 2) * hit.accuracy : 0;

/** One Pokémon's sensible actions: its best hits, Fake Out, Protect and field moves. */
function optionsOf(start: TurnStart, side: TurnSide, index: Slot, cache: DamageCache): Option[] {
  const { mon } = start.battlers.find((b) => b.side === side && b.index === index)!;
  const attacks = (mon.moves ?? []).flatMap((move) => {
    const effects = moveEffects(move);
    if (!effects || effects.data.category === "Status" || effects.key === "fake-out") return [];
    if (!actionMove(mon, { kind: "attack", move, target: 0 })) return [];
    const hits = SLOTS.map((aim) => previewHit(start, { side, index }, aim, move, cache));
    const damage = hits.map(expected) as [number, number];
    const first = hits.some((hit) => (hit?.priority ?? 0) > 0);
    return [{ move, damage, first, isSpread: !!effects.data.isSpread, effects }];
  });
  type Attack = (typeof attacks)[number];
  const options = new Map<string, Option>();
  const add = (action: Action, damage: [number, number] = [0, 0]) =>
    options.set(JSON.stringify(action), { action, damage });
  const addAttack = ({ move, damage, isSpread }: Attack, target: Slot) => {
    if (isSpread) add({ kind: "attack", move, target: 0 }, damage);
    else {
      add({ kind: "attack", move, target }, target === 0 ? [damage[0], 0] : [0, damage[1]]);
    }
  };
  const best = (list: Attack[], value: (attack: Attack) => number) =>
    list.reduce<Attack | null>(
      (top, attack) => (value(attack) > 0 && (!top || value(attack) > value(top)) ? attack : top),
      null,
    );
  for (const target of SLOTS) {
    const strongest = best(attacks, (attack) => attack.damage[target]);
    if (strongest) addAttack(strongest, target);
    const quick = best(
      attacks.filter((attack) => attack.first),
      (attack) => attack.damage[target],
    );
    if (quick) addAttack(quick, target);
    const fakeOut: Action = { kind: "fakeOut", target };
    const hit = actionMove(mon, fakeOut)
      ? previewHit(start, { side, index }, target, "Fake Out", cache)
      : null;
    if (hit) add(fakeOut, target === 0 ? [expected(hit), 0] : [0, expected(hit)]);
  }
  const spread = attacks.filter((attack) => attack.isSpread);
  const both = ({ damage }: Attack) => damage[0] + damage[1];
  const widest = best(spread, both);
  if (widest) addAttack(widest, 0);
  const slowing = best(
    spread.filter((attack) => (attack.effects.targetStages?.spe ?? 0) < 0),
    both,
  );
  if (slowing) addAttack(slowing, 0);
  for (const kind of ["tailwind", "trickRoom", "auroraVeil", "protect"] as const) {
    if (kind === "auroraVeil" && start.field.weather !== "Snow") continue;
    if (actionMove(mon, { kind })) add({ kind });
  }
  if (options.size === 0) add({ kind: "wait" });
  return [...options.values()];
}

const SUPPORT = new Set<Action["kind"]>(["fakeOut", "tailwind", "trickRoom", "auroraVeil"]);

/** Every turn one side could play: an option each, but not both Protecting or both Faking Out one foe. */
function turnsOf(options: [Option[], Option[]]): Actions[] {
  return options[0].flatMap(({ action: a }) =>
    options[1].flatMap(({ action: b }): Actions[] => {
      if (a.kind === "protect" && b.kind === "protect") return [];
      if (a.kind === "fakeOut" && b.kind === "fakeOut" && a.target === b.target) return [];
      return [[a, b]];
    }),
  );
}

/** A few plain turns to judge the other side's options against: both on one foe, or support and a hit. */
function plainTurns(options: [Option[], Option[]]): Actions[] {
  const strongest = (list: Option[], value: (option: Option) => number) =>
    list.reduce((top, option) => (value(option) > value(top) ? option : top)).action;
  const on = (target: Slot): Actions => [
    strongest(options[0], ({ damage }) => damage[target]),
    strongest(options[1], ({ damage }) => damage[target]),
  ];
  const widest = (list: Option[]) => strongest(list, ({ damage }) => damage[0] + damage[1]);
  const turns = [on(0), on(1)];
  for (const slot of SLOTS) {
    const support = options[slot].find(({ action }) => SUPPORT.has(action.kind))?.action;
    if (!support) continue;
    turns.push(slot === 0 ? [support, widest(options[1])] : [widest(options[0]), support]);
  }
  return turns;
}

/* ---------- What a turn is worth ---------- */

const standing = (percent: number) =>
  percent > 0 ? ALIVE_VALUE + (1 - ALIVE_VALUE) * (percent / 100) : 0;

/** Each Pokémon's best hit on each of the other side, in expected %: reach[side][attacker][target]. */
type Reach = Record<TurnSide, [[number, number], [number, number]]>;

function reachOf(mine: [Option[], Option[]], others: [Option[], Option[]]): Reach {
  const best = (options: Option[]) =>
    SLOTS.map((target) =>
      Math.max(
        0,
        ...options.map(({ action, damage }) => (action.kind === "fakeOut" ? 0 : damage[target])),
      ),
    ) as [number, number];
  return {
    yours: [best(mine[0]), best(mine[1])],
    theirs: [best(others[0]), best(others[1])],
  };
}

/**
 * Who's winning next turn, −1 to 1: for each two left facing each other, the
 * one that KOs first (its best hit against the HP left, its new Speed) — or
 * half for one that KOs but moves second. Tailwind, Trick Room and Icy Wind
 * count here, when they change who KOs whom.
 */
function duelEdge({ hpLeft, speeds, field }: PlayedTurn, reach: Reach): number {
  const edges = SLOTS.flatMap((yours) =>
    SLOTS.flatMap((theirs) => {
      const left = { yours: hpLeft.yours[yours], theirs: hpLeft.theirs[theirs] };
      if (left.yours <= 0 || left.theirs <= 0) return [];
      const youKo = reach.yours[yours][theirs] >= left.theirs;
      const theyKo = reach.theirs[theirs][yours] >= left.yours;
      const ahead = speeds.yours[yours] - speeds.theirs[theirs];
      const youFirst = field.trickRoom ? ahead < 0 : ahead > 0;
      if (youKo && theyKo) return [youFirst ? 1 : -1];
      if (youKo) return [youFirst ? 1 : 0.5];
      if (theyKo) return [youFirst ? -0.5 : -1];
      return [0];
    }),
  );
  return edges.length > 0 ? average(edges) : 0;
}

/** A turn's score for you, its near-KOs and small misses weighed in. A risky move's miss is its own turn (playScored). */
function valueOf(turn: PlayedTurn, reach: Reach): number {
  const { hpLeft, field } = turn;
  const value = { yours: 0, theirs: 0 };
  for (const side of SIDES) {
    for (const index of SLOTS) {
      let worth = standing(hpLeft[side][index]);
      let hp = 100;
      for (const event of turn.events) {
        if (event.kind !== "hit") continue;
        for (const hit of event.targets) {
          if (hit.side !== side || hit.index !== index || hit.blocked) continue;
          const lands = hit.accuracy < RISKY_ACCURACY ? 1 : hit.accuracy;
          const kos = hit.koChance / hit.accuracy;
          worth = hit.fainted
            ? lands * (1 - kos) * standing(5) + (1 - lands) * standing(hp)
            : worth * (1 - lands * kos) + ((1 - lands) * (1 - ALIVE_VALUE) * hit.percent) / 100;
          hp = Math.max(0, hp - hit.percent);
        }
      }
      value[side] += worth;
    }
  }
  const duels = duelEdge(turn, reach) * DUEL_VALUE;
  const lasting = (side: TurnSide) =>
    Number(field.auroraVeil[side]) * VEIL_VALUE + Number(field.tailwind[side]) * TAILWIND_VALUE;
  return (value.yours - value.theirs + duels + lasting("yours") - lasting("theirs")) / 2;
}

/** Plays a turn and scores it, a risky move's miss played out as well. */
function playScored(
  start: TurnStart,
  yours: Actions,
  theirs: Actions,
  reach: Reach,
  cache: DamageCache,
): number {
  const turn = playTurn(start, { yours, theirs }, { cache });
  const risky = turn.events
    .flatMap((event) => {
      if (event.kind !== "hit") return [];
      const accuracy = Math.min(...event.targets.map((t) => (t.blocked ? 1 : t.accuracy)));
      return accuracy < RISKY_ACCURACY ? [{ side: event.side, index: event.index, accuracy }] : [];
    })
    .slice(0, 2);
  let score = 0;
  for (let branch = 0; branch < 1 << risky.length; branch++) {
    const misses = risky.filter((_, at) => branch & (1 << at));
    const chance = risky.reduce(
      (product, { accuracy }, at) => product * (branch & (1 << at) ? 1 - accuracy : accuracy),
      1,
    );
    const played = branch === 0 ? turn : playTurn(start, { yours, theirs }, { cache, misses });
    score += chance * valueOf(played, reach);
  }
  return score;
}

/* ---------- Comparing ---------- */

const uses = (turn: Actions, kind: Action["kind"]) => turn.some((action) => action.kind === kind);

/** The best few turns of a side, by how they do against the other's plain ones. */
function keepBest(turns: Actions[], score: (turn: Actions) => number): Actions[] {
  const ranked = turns
    .map((turn) => ({ turn, score: score(turn) }))
    .sort((a, b) => b.score - a.score)
    .map(({ turn }) => turn);
  const kept = ranked.slice(0, KEPT_TURNS);
  // Speed control always gets a look: what it's worth shows later than this turn.
  for (const kind of ["tailwind", "trickRoom"] as const) {
    const turn = ranked.find((candidate) => uses(candidate, kind));
    if (turn && !kept.some((candidate) => uses(candidate, kind))) kept.push(turn);
  }
  return kept;
}

/** Your best turn with one lead against one of theirs. */
export function playLeads(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  yours: Lead,
  theirs: Lead,
  cache: DamageCache = new Map(),
): LeadMatchup {
  const start = startLeads(team, opponent, yours, theirs);
  const options = (side: TurnSide) =>
    SLOTS.map((index) => optionsOf(start, side, index, cache)) as [Option[], Option[]];
  const mine = options("yours");
  const others = options("theirs");
  const reach = reachOf(mine, others);
  const score = (a: Actions, b: Actions) => playScored(start, a, b, reach, cache);
  const plainMine = plainTurns(mine);
  const plainOthers = plainTurns(others);
  const replies = keepBest(turnsOf(others), (b) => -average(plainMine.map((a) => score(a, b))));
  const turns = keepBest(turnsOf(mine), (a) => average(plainOthers.map((b) => score(a, b))));

  let best: { yours: Actions; score: number; worst: number } | null = null;
  for (const turn of turns) {
    const scores = replies.map((reply) => score(turn, reply));
    const worst = Math.min(...scores);
    const total = mix(average(scores), worst);
    if (!best || total > best.score) {
      best = { yours: turn, score: total, worst: scores.indexOf(worst) };
    }
  }
  const chosen = best!;
  const reply = replies[chosen.worst];
  const speedControl = (["tailwind", "trickRoom"] as const).flatMap((kind) => {
    const set = replies.filter((candidate) => uses(candidate, kind));
    if (set.length === 0) return [];
    const isUp = (b: Actions) => {
      const { field } = playTurn(start, { yours: chosen.yours, theirs: b }, { cache });
      return kind === "tailwind" ? field.tailwind.theirs : !!field.trickRoom;
    };
    const by = theirs.slots[set[0].findIndex((action) => action.kind === kind)];
    return [{ kind, by, stopped: !set.some(isUp) }];
  });
  return {
    theirs,
    score: chosen.score,
    yours: chosen.yours,
    reply,
    turn: playTurn(start, { yours: chosen.yours, theirs: reply }, { cache }),
    speedControl,
  };
}

const sameSlots = (a: LeadSlots, b: LeadSlots) => a.includes(b[0]) && a.includes(b[1]);

/** One lead against all of theirs. With `expected`, that lead of theirs counts as much as the rest together. */
export function scoreLead(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  lead: Lead,
  { expected: likely, cache = new Map() }: { expected?: LeadSlots; cache?: DamageCache } = {},
): LeadResult {
  // A pair of theirs with two Mega Stones counts once, as the Mega that's worse for you.
  const byPair = new Map<string, LeadMatchup>();
  for (const theirs of leadsOf(opponent, { saveMega: false })) {
    const matchup = playLeads(team, opponent, lead, theirs, cache);
    const key = theirs.slots.join();
    const known = byPair.get(key);
    if (!known || matchup.score < known.score) byPair.set(key, matchup);
  }
  const matchups = [...byPair.values()].sort((a, b) => a.score - b.score);
  const all = average(matchups.map((matchup) => matchup.score));
  const worst = average(matchups.slice(0, WORST_LEADS).map((matchup) => matchup.score));
  const named = likely && matchups.find((matchup) => sameSlots(matchup.theirs.slots, likely));
  const score = mix(all, worst);
  return {
    ...lead,
    matchups,
    average: all,
    worst,
    score: named ? (score + named.score) / 2 : score,
  };
}

/** Every lead of yours, best first. */
export function compareLeads(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  options: { expected?: LeadSlots; cache?: DamageCache } = {},
): LeadResult[] {
  const cache = options.cache ?? new Map();
  return leadsOf(team, { saveMega: true })
    .map((lead) => scoreLead(team, opponent, lead, { ...options, cache }))
    .sort((a, b) => b.score - a.score);
}

/** A move's name as it's written in the set, for showing an action. */
export function actionLabel(mon: ParsedPokemon, action: Action): string {
  const move = actionMove(mon, action);
  return move ? (moveEffects(move)?.data.name ?? move) : "—";
}
