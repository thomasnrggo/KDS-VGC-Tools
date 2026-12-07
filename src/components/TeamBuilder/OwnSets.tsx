"use client";

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { TextAction } from "../Button";
import { ItemIcon } from "../ItemIcon";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { compactStatPoints, isSameSet, type OwnTeamSet } from "@/lib/teamSets";
import type { ParsedPokemon } from "@/types";

/** Sets listed before "Show all" (archived teams' sets only show after it). */
const SHOWN = 3;

interface OwnSetsProps {
  /** Your sets of the slot's Pokémon from your other teams (setsFromOwnTeams). */
  sets: OwnTeamSet[];
  /** The slot's Pokémon now — the set it already holds is marked, not offered. */
  current: ParsedPokemon | null;
  /** Fills the slot with the set (and brings its calcs, see setsFromOwnTeams). */
  onUse: (set: OwnTeamSet) => void;
}

/**
 * The Team Builder's "Your sets": the slot's Pokémon as you built it on your
 * other teams — item, nature, Stat Points, moves and the teams it's on — and
 * "Use" to fill the slot with it (the whole set). Nothing when you have none.
 */
export function OwnSets({ sets, current, onUse }: OwnSetsProps) {
  const t = useMessages();
  const text = usePokemonText();
  const [showAll, setShowAll] = useState(false);
  if (sets.length === 0) return null;
  // Archived teams' sets wait behind Show all.
  const collapsed = sets.filter((set) => !set.archived).slice(0, SHOWN);
  const shown = showAll ? sets : collapsed;

  return (
    <section
      aria-label={t.teamBuilder.ownSets}
      className="flex flex-col gap-1 rounded-lg border border-zinc-200 bg-raised p-2"
    >
      <h3 className="px-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
        {t.teamBuilder.ownSets}
        <span className="ml-1.5 font-normal tracking-normal normal-case">
          {t.teamBuilder.ownSetsHint}
        </span>
      </h3>
      {shown.length > 0 && (
        <ul className="flex flex-col divide-y divide-zinc-100">
          {shown.map((set) => {
            const { pokemon } = set;
            const inUse = isSameSet(current, pokemon);
            return (
              <li
                key={set.teams.join("|") + (pokemon.evs ?? "") + (pokemon.item ?? "")}
                className="flex flex-col gap-0.5 px-1 py-1.5 text-sm"
              >
                {/* Item, nature and Stat Points; the teams it's on and Use. */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-zinc-900">
                    {pokemon.item && <ItemIcon item={pokemon.item} size={18} />}
                    {pokemon.item ? text.item(pokemon.item) : t.teamBuilder.noItem}
                  </span>
                  <span className="text-xs text-zinc-600 tabular-nums">
                    {[pokemon.nature && text.nature(pokemon.nature), compactStatPoints(pokemon.evs)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="ml-auto text-xs text-zinc-500">
                    {t.teamBuilder.onTeams(set.teams.join(", "))}
                    {set.archived && ` · ${t.teamBuilder.archived}`}
                    {set.calcs.length > 0 && ` · ${t.teamBuilder.setCalcs(set.calcs.length)}`}
                  </span>
                  {inUse ? (
                    <span className="text-xs font-medium text-green-700">
                      {t.teamBuilder.setInUse}
                    </span>
                  ) : (
                    <TextAction className="text-xs" onClick={() => onUse(set)}>
                      {t.teamBuilder.useSet}
                    </TextAction>
                  )}
                </div>
                {/* Its moves. */}
                <p className="pl-6 text-xs text-zinc-600">
                  {(pokemon.moves ?? []).filter(Boolean).map(text.move).join(" · ")}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {collapsed.length < sets.length && (
        <TextAction className="self-start px-1 text-xs" onClick={() => setShowAll((on) => !on)}>
          {showAll ? t.teamBuilder.showFewerSets : t.teamBuilder.showAllSets(sets.length)}
        </TextAction>
      )}
    </section>
  );
}

/**
 * "Your sets · 4": a chip that says you have sets of this Pokémon on your
 * other teams and opens them (OwnSets) in a popover — out of the way until
 * wanted. Picking one fills the slot and closes it. Nothing when there are none.
 */
export function OwnSetsButton({ sets, current, onUse }: OwnSetsProps) {
  const t = useMessages();
  const [open, setOpen] = useState(false);
  if (sets.length === 0) return null;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`${t.teamBuilder.ownSetsCount(sets.length)} ${t.teamBuilder.ownSetsHint}`}
        className="flex items-center gap-1 rounded-full border border-zinc-300 bg-raised px-3 py-1 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:border-zinc-400 hover:text-zinc-900 data-[popup-open]:border-zinc-600"
      >
        {t.teamBuilder.ownSetsCount(sets.length)}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-50"
        >
          <Popover.Popup className="w-[min(44rem,calc(100vw-2rem))] rounded-lg shadow-lg outline-none">
            <OwnSets
              sets={sets}
              current={current}
              onUse={(set) => {
                onUse(set);
                setOpen(false);
              }}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
