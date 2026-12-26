"use client";

import Link from "next/link";
import { ItemSpeed } from "../ItemSpeed";
import { useState } from "react";
import { calculateStatBreakdown } from "@/lib/stats/calculateFinalStats";
import { resolveTypes } from "@/lib/damage/calculateDamage";
import { candidateFormKeys } from "@/lib/species/candidateFormKeys";
import { speciesNamesMegaForm, stripMegaSuffix } from "@/lib/species/megaForm";
import { resolveEffectiveAbility } from "@/lib/species/resolveEffectiveAbility";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { PokemonSprite } from "../PokemonSprite";
import { ItemIcon } from "../ItemIcon";
import { TypeIcon } from "../TypeIcon";
import { NATURE_MODIFIERS } from "@/constants/natures";
import movesData from "@/data/moves.json";
import type { ParsedPokemon, StatKey, TeamSheetMode } from "@/types";
import type { MoveData } from "@/types/damage";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { Icon } from "../Icon";
import { IconButton } from "../Button";
import { copyPokemonExport } from "@/lib/teamExport";
import { IconName } from "@/enums";
import { cn } from "@/lib/utils";

const MOVES = movesData as unknown as Record<string, MoveData>;

const STAT_ORDER: StatKey[] = ["hp", "atk", "def", "spa", "spd", "spe"];
// Stat Points cap per stat in Pokémon Champions — the bar's full width.
const MAX_STAT_POINTS = 32;

interface PokemonReportCardProps {
  pokemon: ParsedPokemon;
  /** "open" (a shared open team sheet) leaves out nature and stats — the shared copy has no Stat Points or nature to compute them from. */
  sheet?: TeamSheetMode;
  /** Starts collapsed to just its sprite header; clicking the header expands the rest (the Calcs tab). */
  collapsible?: boolean;
  /** Where clicking the card goes — your team's Pokémon in the Team Builder. Its own buttons keep their clicks. */
  href?: string;
  /** Removes it from the team (asking first is the caller's) — only where you can edit the team. */
  onRemove?: () => void;
}

/**
 * One Pokémon on the Team Report — a compact card (six fit in a row on
 * desktop): sprite with its types, held item and a Mega toggle, then
 * ability, moves, and stats. With Stat Points pasted, the stats are a table
 * — a bar per stat for its points, a +/− nature marker, and the Final
 * value — which carries the nature on its own. Without them, the nature
 * line and a one-line Final stat strip show instead (base and points in
 * each stat's tooltip).
 *
 * A Pokémon holding its own Mega Stone (or pasted as its Mega form) shows
 * the Mega by default, like PokemonHoverCard; the "Mega" pill switches the
 * sprite, types, ability and stats to the base form and back.
 */
export function PokemonReportCard({
  pokemon,
  sheet = "closed",
  collapsible = false,
  href,
  onRemove,
}: PokemonReportCardProps) {
  const t = useMessages();
  const text = usePokemonText();
  const STAT_LABELS = t.stats.short;
  const speciesIsMegaForm = speciesNamesMegaForm(pokemon.species);
  const hasMegaForm =
    speciesIsMegaForm || candidateFormKeys(pokemon.species, pokemon.item).length > 1;
  const [showMega, setShowMega] = useState(true);
  const [isExpanded, setIsExpanded] = useState(!collapsible);
  // The form everything below is resolved from: dropping the item (and any
  // "-Mega" in the species) gives the base form.
  const formPokemon: ParsedPokemon =
    hasMegaForm && !showMega
      ? {
          ...pokemon,
          species: speciesIsMegaForm ? stripMegaSuffix(pokemon.species) : pokemon.species,
          item: undefined,
        }
      : pokemon;

  const types = resolveTypes(formPokemon.species, formPokemon.item) ?? [];
  const ability = resolveEffectiveAbility(formPokemon.species, formPokemon.item, pokemon.ability);
  const breakdown = calculateStatBreakdown(formPokemon);
  const nature = pokemon.nature ? NATURE_MODIFIERS[pokemon.nature.toLowerCase()] : undefined;

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 shadow-sm",
        href && "transition-colors hover:border-zinc-400",
      )}
    >
      {/* No visible name header (trying the card without one) — the sprite
          and its tooltip identify the Pokémon; screen readers still get it. */}
      <h3 className="sr-only">{text.species(pokemon.species)}</h3>
      {/* The whole card opens the Pokémon in the Team Builder; the copy and
          Mega buttons sit above this link (z-10) and keep their own clicks. */}
      {href && !collapsible && (
        <Link
          href={href}
          aria-label={t.pokemonCard.editPokemon(text.species(pokemon.species))}
          title={t.pokemonCard.editPokemon(text.species(pokemon.species))}
          className="absolute inset-0 z-[5] rounded-xl focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none"
        />
      )}

      {/* Collapsible on phones: a slim row instead of the tall sprite header, so a
          column of them (the Calcs tab) leaves room for the calcs themselves. */}
      {collapsible && (
        <div className="relative flex h-14 items-center gap-2 bg-zinc-100 pr-2 pl-1 sm:hidden">
          <button
            type="button"
            onClick={() => setIsExpanded((value) => !value)}
            aria-expanded={isExpanded}
            aria-label={`${text.species(pokemon.species)}: ${
              isExpanded ? t.pokemonCard.hideDetails : t.pokemonCard.showDetails
            }`}
            className="absolute inset-0 z-0 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none focus-visible:ring-inset active:bg-zinc-200/60"
          />
          <span className="pointer-events-none relative h-12 w-12 shrink-0">
            <PokemonSprite species={formPokemon.species} item={formPokemon.item} fill icon />
          </span>
          <span className="pointer-events-none min-w-0 truncate text-sm font-semibold text-zinc-900">
            {text.species(formPokemon.species)}
          </span>
          {types.length > 0 && (
            <span className="pointer-events-none flex shrink-0 gap-1">
              {types.map((type) => (
                <span key={type} className="overflow-hidden rounded">
                  <TypeIcon type={type} size={18} />
                </span>
              ))}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {pokemon.item && (
              <span
                title={text.item(pokemon.item)}
                className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50"
              >
                <ItemIcon item={pokemon.item} size={20} />
              </span>
            )}
            {hasMegaForm && (
              <button
                type="button"
                onClick={() => setShowMega((value) => !value)}
                aria-pressed={showMega}
                title={showMega ? t.pokemonCard.showingMega : t.pokemonCard.showMega}
                className={cn(
                  "relative z-10 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                  showMega
                    ? "border-zinc-600 bg-chrome-600 text-white"
                    : "border-zinc-300 bg-zinc-50 text-zinc-500",
                )}
              >
                {t.pokemonCard.mega}
              </button>
            )}
            <Icon
              name={isExpanded ? IconName.ExpandLess : IconName.ExpandMore}
              size={20}
              className="pointer-events-none text-zinc-500"
            />
          </span>
        </div>
      )}

      <div className={cn("relative h-32 bg-zinc-100", collapsible && "hidden sm:block")}>
        {/* Collapsible: the whole header toggles the details, behind the
            item and Mega controls (which keep their own clicks). */}
        {collapsible && (
          <button
            type="button"
            onClick={() => setIsExpanded((value) => !value)}
            aria-expanded={isExpanded}
            aria-label={`${text.species(pokemon.species)}: ${
              isExpanded ? t.pokemonCard.hideDetails : t.pokemonCard.showDetails
            }`}
            className="absolute inset-0 z-0 hover:bg-zinc-200/40 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none focus-visible:ring-inset"
          />
        )}
        {collapsible && (
          <Icon
            name={isExpanded ? IconName.ExpandLess : IconName.ExpandMore}
            size={20}
            className="pointer-events-none absolute top-2 right-2 z-10 text-zinc-500"
          />
        )}
        {types.length > 0 && (
          <span className="pointer-events-none absolute top-2 left-2 z-10 flex gap-1">
            {types.map((type) => (
              <span key={type} className="overflow-hidden rounded">
                <TypeIcon type={type} size={22} />
              </span>
            ))}
          </span>
        )}
        {/* Remove, a small icon in the corner — only on a team you can edit (it asks
            first). Copy is the labelled button at the card's foot. */}
        {!collapsible && onRemove && (
          <IconButton
            variant="ghost"
            onClick={onRemove}
            aria-label={t.teamBuilder.remove(text.species(pokemon.species))}
            title={t.teamBuilder.remove(text.species(pokemon.species))}
            className="absolute top-2 right-2 z-10 h-7 w-7 hover:bg-zinc-200 hover:text-red-600"
          >
            <Icon name={IconName.Delete} size={16} />
          </IconButton>
        )}
        {/* Its nickname, over the top of the image — like the Team Builder's, and the card keeps its size. */}
        {pokemon.nickname && (
          <span
            title={`${t.pokemonCard.nickname} ${pokemon.nickname}`}
            className="absolute top-2 left-1/2 z-10 max-w-[50%] -translate-x-1/2 truncate rounded-full border border-zinc-200 bg-raised/90 px-2 py-0.5 text-xs font-semibold text-zinc-900 shadow-sm"
          >
            {pokemon.nickname}
          </span>
        )}
        <div className="pointer-events-none absolute inset-y-2 left-1/2 w-28 -translate-x-1/2">
          <div className="relative h-full w-full">
            <PokemonSprite species={formPokemon.species} item={formPokemon.item} fill />
          </div>
        </div>
        {pokemon.item && (
          <span
            title={text.item(pokemon.item)}
            className="absolute bottom-2 left-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 shadow-sm"
          >
            <ItemIcon item={pokemon.item} size={24} />
          </span>
        )}
        {hasMegaForm && (
          <button
            type="button"
            onClick={() => setShowMega((value) => !value)}
            aria-pressed={showMega}
            title={showMega ? t.pokemonCard.showingMega : t.pokemonCard.showMega}
            className={cn(
              "absolute right-2 bottom-2 z-10 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
              showMega
                ? "border-zinc-600 bg-chrome-600 text-white"
                : "border-zinc-300 bg-zinc-50 text-zinc-500 hover:bg-zinc-100",
            )}
          >
            {t.pokemonCard.mega}
          </button>
        )}
      </div>

      <div
        className={cn(
          "flex-1 flex-col gap-2.5 p-3 text-sm text-zinc-800",
          isExpanded ? "flex" : "hidden",
        )}
      >
        {ability && (
          <p className="truncate">
            <span className="text-zinc-500">{t.pokemonCard.ability}</span>{" "}
            <span className="font-semibold text-zinc-900">{text.ability(ability)}</span>
          </p>
        )}

        {/* The nature by name — the stat table only marks it with +/−. Left
            to the fallback below when there's no table, and to the open sheet. */}
        {sheet !== "open" && breakdown && pokemon.nature && (
          <p className="-mt-1.5 truncate">
            <span className="text-zinc-500">{t.pokemonCard.nature}</span>{" "}
            <span className="font-semibold text-zinc-900">{text.nature(pokemon.nature)}</span>
          </p>
        )}

        {/* Always four move slots — missing ones show as empty pills, so a Pokémon
            with no moves yet looks like the others, not blank. */}
        <ul className="flex flex-col gap-2">
          {Array.from(
            { length: Math.max(4, pokemon.moves?.length ?? 0) },
            (_, index) => pokemon.moves?.[index] ?? "",
          ).map((move, index) => {
            const type = move ? MOVES[normalizeSpeciesKey(move)]?.type : undefined;
            // A pill per move, its type icon filling the left edge.
            return (
              <li
                key={`${move}-${index}`}
                className="flex h-[22px] min-w-0 items-center overflow-hidden rounded bg-zinc-100"
              >
                {type ? (
                  <TypeIcon type={type} size={22} />
                ) : (
                  <span className="h-[22px] w-[22px] shrink-0 bg-zinc-300" />
                )}
                <span className="truncate px-2 text-[13px] font-semibold text-zinc-900">
                  {text.move(move)}
                </span>
              </li>
            );
          })}
        </ul>

        {sheet === "open" ? null : breakdown ? (
          <div
            title={
              pokemon.nature ? t.pokemonCard.natureTitle(text.nature(pokemon.nature)) : undefined
            }
            // No row gap, so the Final column's left border reads as one
            // continuous divider; rows get their spacing from padding.
            className="mt-auto grid grid-cols-[2.25rem_1fr_1.25rem_0.75rem_2.5rem] items-center gap-x-1.5 text-sm tabular-nums"
          >
            {STAT_ORDER.map((stat) => {
              const boosted = breakdown.final.increasedStat === stat;
              const lowered = breakdown.final.decreasedStat === stat;
              const tone = boosted ? "text-red-600" : lowered ? "text-blue-600" : "";
              const points = breakdown.statPoints[stat];
              // The stat screen's Speed, not the in-battle one: an item that
              // changes it (Choice Scarf, Iron Ball) is noted with a * instead.
              const itemSpeed =
                stat === "spe" &&
                breakdown.final.speedBeforeItem !== undefined &&
                breakdown.final.spe !== breakdown.final.speedBeforeItem
                  ? breakdown.final.spe
                  : undefined;
              return (
                <div
                  key={stat}
                  title={t.pokemonCard.base(breakdown.base[stat])}
                  className="contents"
                >
                  <span className={cn("py-0.5", tone)}>{STAT_LABELS[stat]}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-zinc-200">
                    <span
                      className="block h-full rounded-full bg-zinc-400"
                      style={{
                        width: `${(Math.min(points, MAX_STAT_POINTS) / MAX_STAT_POINTS) * 100}%`,
                      }}
                    />
                  </span>
                  <span className="text-right font-semibold text-zinc-900">{points}</span>
                  <span className={cn("text-center", tone)}>
                    {boosted ? "+" : lowered ? "-" : ""}
                  </span>
                  <span className="self-stretch border-l border-zinc-300 py-0.5 text-right text-zinc-800">
                    {itemSpeed !== undefined &&
                    formPokemon.item &&
                    breakdown.final.speedBeforeItem !== undefined ? (
                      <ItemSpeed
                        speed={breakdown.final.speedBeforeItem}
                        withItem={itemSpeed}
                        item={formPokemon.item}
                      />
                    ) : (
                      breakdown.final[stat]
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          // An unknown species: no stats to show, just the nature.
          pokemon.nature && (
            <p className="truncate">
              {text.nature(pokemon.nature)}
              {nature?.increased && nature.decreased && (
                <>
                  {" "}
                  (<span className="text-red-600">+{STAT_LABELS[nature.increased]}</span>,{" "}
                  <span className="text-blue-600">-{STAT_LABELS[nature.decreased]}</span>)
                </>
              )}
            </p>
          )
        )}
      </div>

      {/* Copy this Pokémon's Showdown export, at the foot of the card (the Calcs tab's
          collapsible card leaves it out). Above the card's link, so it keeps its own click. */}
      {!collapsible && (
        <div className="relative z-10 border-t border-zinc-200 px-1.5 py-1">
          <button
            type="button"
            onClick={() => copyPokemonExport(pokemon, text.species(pokemon.species), sheet)}
            aria-label={t.calcPanel.copyAsExport(text.species(pokemon.species))}
            title={t.calcPanel.copyAsExportHint}
            className="flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none"
          >
            <Icon name={IconName.ContentCopy} size={16} />
            {t.calcPanel.copyToClipboard}
          </button>
        </div>
      )}
    </div>
  );
}
