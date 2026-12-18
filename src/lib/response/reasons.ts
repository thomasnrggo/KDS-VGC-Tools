import type { TurnSide } from "@/lib/damage/doublesTurn";
import type { ParsedPokemon } from "@/types";
import type { Back } from "./chooseBack";
import { startLeads, type LeadResult } from "./compareLeads";
import { previewHit, startSpeeds, type DamageCache, type Slot, type TurnField } from "./playTurn";

/**
 * Why a plan struggles, as data (the card and the script write the text).
 * `yours` and `theirs` are indexes into each team.
 */
export type Reason =
  /** Their weather or terrain takes yours over. */
  | {
      kind: "fieldReplaced";
      yours: number;
      theirs: number;
      from: NonNullable<TurnField["weather"] | TurnField["terrain"]>;
      to: NonNullable<TurnField["weather"] | TurnField["terrain"]>;
    }
  /** One hit KOs one of your leads: `first` before it moves, `sure` on every roll. */
  | {
      kind: "leadKod";
      yours: number;
      theirs: number;
      move: string;
      min: number;
      max: number;
      first: boolean;
      sure: boolean;
      speeds: { yours: number; theirs: number };
    }
  /** Their Tailwind or Trick Room goes up through your best turn, in `leads` of the `of` leads with it. */
  | {
      kind: "speedControl";
      control: "tailwind" | "trickRoom";
      theirs: number;
      leads: number;
      of: number;
    }
  /** None of your four answers it. */
  | { kind: "unanswered"; theirs: number };

export interface WeighedReason {
  reason: Reason;
  /** 0–1. */
  weight: number;
}

const SLOTS = [0, 1] as const;

interface FieldChange {
  side: TurnSide;
  index: Slot;
  kind: "weather" | "terrain";
  value: NonNullable<TurnField["weather"] | TurnField["terrain"]>;
}

/** What a reason is about, to tell whether another plan has the same one. */
export function reasonKey(reason: Reason): string {
  switch (reason.kind) {
    case "fieldReplaced":
      return `${reason.kind}|${reason.from}`;
    case "leadKod":
      return `${reason.kind}|${reason.yours}|${reason.theirs}`;
    case "speedControl":
      return `${reason.kind}|${reason.control}`;
    case "unanswered":
      return `${reason.kind}|${reason.theirs}`;
  }
}

/** Everything that troubles a lead and its back, worst first. */
export function reasonsFor(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  lead: LeadResult,
  back: Back | null,
  cache: DamageCache = new Map(),
): WeighedReason[] {
  const found = new Map<string, WeighedReason>();
  const add = (reason: Reason, weight: number) => {
    const key = reasonKey(reason);
    const known = found.get(key);
    if (!known || weight > known.weight) found.set(key, { reason, weight });
  };

  const control = new Map<string, { theirs: number; up: number; of: number }>();
  for (const matchup of lead.matchups) {
    const start = startLeads(team, opponent, lead, matchup.theirs);
    const mine = (slot: Slot) => lead.slots[slot];
    const other = (slot: Slot) => matchup.theirs.slots[slot];

    const changes = start.events.flatMap((event): FieldChange[] => {
      const { side, index } = event;
      if (event.kind === "weather")
        return [{ side, index, kind: event.kind, value: event.weather }];
      if (event.kind === "terrain")
        return [{ side, index, kind: event.kind, value: event.terrain }];
      return [];
    });
    for (const kind of ["weather", "terrain"] as const) {
      const sets = changes.filter((change) => change.kind === kind);
      const yours = sets.findLast((set) => set.side === "yours");
      const last = sets.at(-1);
      if (yours && last?.side === "theirs") {
        add(
          {
            kind: "fieldReplaced",
            yours: mine(yours.index),
            theirs: other(last.index),
            from: yours.value,
            to: last.value,
          },
          0.8,
        );
      }
    }

    const speeds = startSpeeds(start);
    for (const from of SLOTS) {
      for (const aim of SLOTS) {
        for (const move of opponent[other(from)].moves ?? []) {
          const hit = previewHit(start, { side: "theirs", index: from }, aim, move, cache);
          if (!hit || hit.max < 100) continue;
          const sure = hit.min >= 100;
          add(
            {
              kind: "leadKod",
              yours: mine(aim),
              theirs: other(from),
              move: hit.move,
              min: hit.min,
              max: hit.max,
              first: hit.first,
              sure,
              speeds: { yours: speeds.yours[aim], theirs: speeds.theirs[from] },
            },
            (hit.first ? 1 : 0.6) * (sure ? 1 : 0.6) * hit.accuracy,
          );
        }
      }
    }

    for (const { kind, by, stopped } of matchup.speedControl) {
      const known = control.get(kind) ?? { theirs: by, up: 0, of: 0 };
      control.set(kind, { ...known, up: known.up + Number(!stopped), of: known.of + 1 });
    }
  }
  for (const [kind, { theirs, up, of }] of control) {
    if (up === 0) continue;
    add(
      {
        kind: "speedControl",
        control: kind as "tailwind" | "trickRoom",
        theirs,
        leads: up,
        of,
      },
      0.9 * (up / of),
    );
  }
  for (const theirs of back?.unanswered ?? []) add({ kind: "unanswered", theirs }, 0.75);
  return [...found.values()].sort((a, b) => b.weight - a.weight);
}

/** What a reason that plan B has as well still counts for: it doesn't explain the switch. */
const SHARED_WEIGHT = 0.4;

/** The few reasons worth showing: those plan B avoids first, and at most one per kind and Pokémon of yours. */
export function topReasons(reasons: WeighedReason[], planB: WeighedReason[], count = 3): Reason[] {
  const shared = new Set(planB.map(({ reason }) => reasonKey(reason)));
  const shown = new Set<string>();
  return reasons
    .map(({ reason, weight }) => ({
      reason,
      weight: shared.has(reasonKey(reason)) ? weight * SHARED_WEIGHT : weight,
    }))
    .sort((a, b) => b.weight - a.weight)
    .filter(({ reason }) => {
      const about = `${reason.kind}|${"yours" in reason ? reason.yours : ""}`;
      return shown.has(about) ? false : !!shown.add(about);
    })
    .slice(0, count)
    .map(({ reason }) => reason);
}
