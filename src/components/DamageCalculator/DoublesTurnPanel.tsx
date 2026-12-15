"use client";

import { useState } from "react";
import { TogglePill } from "../Button";
import { PokemonSprite } from "../PokemonSprite";
import { Select } from "../Select";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import {
  atRoll,
  simulateTurn,
  type FakeOutPlan,
  type TurnRoll,
  type TurnSide,
} from "@/lib/damage/doublesTurn";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { cn } from "@/lib/utils";
import type { DamageCalcOptions, ParsedPokemon } from "@/types";

const ROLLS: TurnRoll[] = ["low", "medium", "high"];

interface DoublesTurnPanelProps {
  /** The two sides' rosters (the calculator's attacker and defender lists). */
  yourRoster: ParsedPokemon[];
  theirRoster: ParsedPokemon[];
  /** From the calculator's Field. */
  field: Pick<DamageCalcOptions, "weather" | "terrain" | "fairyAura" | "gravity">;
  tailwind: { yours: boolean; theirs: boolean };
}

/** Two of a roster, by index — clicking a third replaces the older pick. */
function usePair(size: number) {
  const [pair, setPair] = useState<[number, number]>([0, 1]);
  const valid: [number, number] = [
    Math.min(pair[0], Math.max(0, size - 1)),
    Math.min(pair[1], Math.max(0, size - 1)),
  ];
  function toggle(index: number) {
    if (valid.includes(index)) return;
    setPair([valid[1], index]);
  }
  return [valid, toggle] as const;
}

const hasFakeOut = (mon: ParsedPokemon) =>
  (mon.moves ?? []).some((move) => normalizeSpeciesKey(move) === "fake-out");

/**
 * The Damage Calculator's 2v2 mode (a preview, behind the calc2v2 flag): two
 * of each side's roster, one turn — the four in move order, what each side's
 * two do together to each of the other's (can they KO it?), and the turn
 * played out with Fake Out, Intimidate, spread moves and speed control. See
 * src/lib/damage/doublesTurn.ts.
 */
export function DoublesTurnPanel({
  yourRoster,
  theirRoster,
  field,
  tailwind,
}: DoublesTurnPanelProps) {
  const t = useMessages();
  const text = usePokemonText();
  const d = t.calc.doubles2v2;
  const [yourPair, toggleYour] = usePair(yourRoster.length);
  const [theirPair, toggleTheir] = usePair(theirRoster.length);
  const [roll, setRoll] = useState<TurnRoll>("high");
  const [trickRoom, setTrickRoom] = useState(false);
  const [focus, setFocus] = useState<{ yours: string; theirs: string }>({
    yours: "auto",
    theirs: "auto",
  });
  const [fakeOut, setFakeOut] = useState<{ yours: string; theirs: string }>({
    yours: "none",
    theirs: "none",
  });

  if (yourRoster.length < 2 || theirRoster.length < 2) {
    return <p className="text-sm text-zinc-500">{d.needTwo}</p>;
  }

  const team: Record<TurnSide, [ParsedPokemon, ParsedPokemon]> = {
    yours: [yourRoster[yourPair[0]], yourRoster[yourPair[1]]],
    theirs: [theirRoster[theirPair[0]], theirRoster[theirPair[1]]],
  };
  const name = (side: TurnSide, index: 0 | 1) => text.species(team[side][index].species);
  const parseFakeOut = (value: string): FakeOutPlan | null => {
    if (value === "none") return null;
    const [user, target] = value.split("-").map(Number) as [0 | 1, 0 | 1];
    return { user, target };
  };
  const result = simulateTurn({
    yours: team.yours,
    theirs: team.theirs,
    field,
    tailwind,
    trickRoom,
    roll,
    focus: {
      yours: focus.yours === "auto" ? null : (Number(focus.yours) as 0 | 1),
      theirs: focus.theirs === "auto" ? null : (Number(focus.theirs) as 0 | 1),
    },
    fakeOut: { yours: parseFakeOut(fakeOut.yours), theirs: parseFakeOut(fakeOut.theirs) },
  });
  const other = (side: TurnSide): TurnSide => (side === "yours" ? "theirs" : "yours");
  const pct = (value: number) => `${Math.round(value * 10) / 10}%`;

  function sideControls(side: TurnSide) {
    const roster = side === "yours" ? yourRoster : theirRoster;
    const pair = side === "yours" ? yourPair : theirPair;
    const toggle = side === "yours" ? toggleYour : toggleTheir;
    const foe = other(side);
    const fakeOutOptions = [
      { value: "none", label: d.noFakeOut },
      ...([0, 1] as const).flatMap((user) =>
        hasFakeOut(team[side][user])
          ? ([0, 1] as const).map((target) => ({
              value: `${user}-${target}`,
              label: d.fakeOutOn(name(side, user), name(foe, target)),
            }))
          : [],
      ),
    ];
    return (
      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
          {side === "yours" ? d.yourSide : d.theirSide}
        </h3>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={d.pickTwo}>
          {roster.map((mon, index) => {
            const picked = pair.includes(index);
            return (
              <button
                key={`${mon.species}-${index}`}
                type="button"
                aria-pressed={picked}
                title={text.species(mon.species)}
                onClick={() => toggle(index)}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl border-2 bg-raised transition-colors",
                  picked ? "border-chrome-800" : "border-zinc-200 opacity-50 hover:opacity-100",
                )}
              >
                <PokemonSprite species={mon.species} item={mon.item} size={36} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            variant="compact"
            ariaLabel={d.focusLabel}
            value={focus[side]}
            onChange={(value) => setFocus((current) => ({ ...current, [side]: value }))}
            options={[
              { value: "auto", label: d.focusAuto(name(foe, result.focus[side])) },
              { value: "0", label: d.focusOn(name(foe, 0)) },
              { value: "1", label: d.focusOn(name(foe, 1)) },
            ]}
          />
          {fakeOutOptions.length > 1 && (
            <Select
              variant="compact"
              ariaLabel={d.fakeOutLabel}
              value={fakeOut[side]}
              onChange={(value) => setFakeOut((current) => ({ ...current, [side]: value }))}
              options={fakeOutOptions}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold text-zinc-800">{d.title}</h2>
        <div className="flex items-center gap-1" role="radiogroup" aria-label={t.pokemonCard.roll}>
          <span className="pr-1 text-xs font-medium text-zinc-500">{t.pokemonCard.roll}</span>
          {ROLLS.map((option) => (
            <TogglePill
              key={option}
              role="radio"
              aria-checked={roll === option}
              active={roll === option}
              onClick={() => setRoll(option)}
              className="px-2.5 py-0.5 text-xs"
            >
              {t.pokemonCard.rolls[option]}
            </TogglePill>
          ))}
        </div>
        <TogglePill
          active={trickRoom}
          onClick={() => setTrickRoom((on) => !on)}
          className="px-2.5 py-0.5 text-xs"
        >
          {d.trickRoom}
        </TogglePill>
        <span className="text-xs text-zinc-500">{d.fieldNote}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sideControls("yours")}
        {sideControls("theirs")}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Move order. */}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{d.order}</h3>
          <ol className="flex flex-col gap-1">
            {result.order.map((actor, position) => (
              <li
                key={`${actor.side}${actor.index}`}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2 py-1 text-sm",
                  actor.side === "yours"
                    ? "bg-sky-50 dark:bg-sky-950/40"
                    : "bg-rose-50 dark:bg-rose-950/40",
                )}
              >
                <span className="w-4 text-xs text-zinc-500">{position + 1}</span>
                <PokemonSprite
                  species={team[actor.side][actor.index].species}
                  item={team[actor.side][actor.index].item}
                  size={28}
                />
                <span className="min-w-0 flex-1 truncate">
                  {name(actor.side, actor.index)}
                  <span className="text-zinc-500">
                    {" "}
                    · {actor.move ? text.move(actor.move) : "—"}
                  </span>
                </span>
                {actor.priority !== 0 && (
                  <span className="rounded bg-zinc-200 px-1 text-[10px] font-semibold text-zinc-700">
                    {actor.priority > 0 ? `+${actor.priority}` : actor.priority}
                  </span>
                )}
                <span className="w-10 text-right text-xs text-zinc-500 tabular-nums">
                  {actor.speed}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* Focus fire. */}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
            {d.focusFire}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {result.focusFire.map((fire) => {
              const total = fire.hits.reduce(
                (sum, hit) => sum + (hit ? atRoll(hit.minPercent, hit.maxPercent, roll) : 0),
                0,
              );
              return (
                <li
                  key={`${fire.side}${fire.target}`}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-md px-2 py-1.5 text-xs",
                    fire.side === "yours"
                      ? "bg-sky-50 dark:bg-sky-950/40"
                      : "bg-rose-50 dark:bg-rose-950/40",
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm font-medium text-zinc-900">
                    {d.bothOn(name(other(fire.side), fire.target))}
                    <span
                      className={cn(
                        "ml-auto rounded-full px-1.5 text-[11px] font-semibold",
                        fire.kos ? "bg-green-600 text-white" : "bg-zinc-200 text-zinc-700",
                      )}
                    >
                      {fire.kos ? d.ko : pct(total)}
                    </span>
                  </span>
                  {fire.hits.map((hit, index) => (
                    <span key={index} className="text-zinc-600">
                      {name(fire.side, index as 0 | 1)}:{" "}
                      {hit
                        ? `${text.move(hit.move)} ${hit.minPercent} – ${hit.maxPercent}%${hit.spread ? ` (${d.spread})` : ""}`
                        : "—"}
                    </span>
                  ))}
                  <span className="text-zinc-500 tabular-nums">
                    {d.together(fire.minPercent.toFixed(1), fire.maxPercent.toFixed(1))}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* The turn. */}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{d.turn}</h3>
          <ol className="flex flex-col gap-1 text-sm">
            {result.events.map((event, position) => (
              <li key={position} className="text-zinc-700">
                {event.kind === "hit"
                  ? d.hitLine(
                      name(event.side, event.index),
                      text.move(event.move),
                      event.targets
                        .map((target) =>
                          d.hitTarget(
                            name(other(event.side), target.index),
                            pct(target.percent),
                            target.fainted,
                          ),
                        )
                        .join(", "),
                    )
                  : event.kind === "fake-out-failed"
                    ? d.fakeOutFailed(
                        name(event.side, event.index),
                        name(other(event.side), event.target),
                      )
                    : event.kind === "flinched"
                      ? d.flinched(name(event.side, event.index))
                      : d.faintedFirst(name(event.side, event.index))}
              </li>
            ))}
          </ol>
          <div className="mt-1 flex flex-col gap-1">
            {(["yours", "theirs"] as const).map((side) => (
              <div key={side} className="flex flex-wrap items-center gap-3 text-xs">
                {result.hpLeft[side].map((left, index) => (
                  <span key={index} className="flex items-center gap-1">
                    <PokemonSprite
                      species={team[side][index].species}
                      item={team[side][index].item}
                      size={22}
                    />
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        left <= 0 ? "text-red-600" : "text-zinc-800",
                      )}
                    >
                      {left <= 0 ? d.fainted : `${left}%`}
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-zinc-500">{d.scope}</p>
    </section>
  );
}
