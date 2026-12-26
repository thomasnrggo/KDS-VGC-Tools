"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { NoSpriteTitles, PokemonSprite } from "../PokemonSprite";
import { TeamCalcRow } from "./TeamCalcsList";
import { Button, TogglePill } from "../Button";
import { Icon } from "../Icon";
import { RowActionsMenu } from "../RowActionsMenu";
import { ItemIcon } from "../ItemIcon";
import { IconName } from "@/enums";
import {
  calcKoGroup,
  calcModifiers,
  calcMove,
  calcOutdated,
  calcPercentRange,
  calcThreat,
  parseCalcLine,
  outdatedCalcs,
  KO_GROUPS,
  type CalcChange,
  type CalcModifiers,
  type KoGroup,
} from "@/lib/teamCalcs";
import { hitsToKo, metaThreatSets, threatMatchups, withSpread } from "@/lib/threats";
import { formatSpeciesDisplayName } from "@/lib/species/formatSpeciesDisplayName";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { speciesLabel } from "@/lib/species/speciesLabel";
import { foldForSearch } from "@/lib/pokemonMatchesQuery";
import { speciesIdentity } from "@/lib/teamIdentity";
import { cn } from "@/lib/utils";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { useMeta } from "@/hooks/useMeta";
import { useMetaSpreads } from "@/hooks/useMetaSpreads";
import type { ParsedPokemon, TeamCalc, TeamCalcSide } from "@/types";

const SIDES: TeamCalcSide[] = ["offensive", "defensive"];

/** Each side's colors, so offensive (blue) and defensive (red) calcs read apart at a glance. */
const SIDE_TONE: Record<TeamCalcSide, { panel: string; heading: string; column: string }> = {
  offensive: {
    panel: "border-l-4 border-sky-500 bg-sky-50 dark:bg-sky-950/40",
    heading: "text-sky-800 dark:text-sky-200",
    column: "bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100",
  },
  defensive: {
    panel: "border-l-4 border-rose-500 bg-rose-50 dark:bg-rose-950/40",
    heading: "text-rose-800 dark:text-rose-200",
    column: "bg-rose-100 text-rose-900 dark:bg-rose-900/60 dark:text-rose-100",
  },
};
/** Meta calcs: the most-used Pokémon of the recent events, each with its most common set. */
export const META_CALC_POKEMON = 20;
const META_POKEMON = META_CALC_POKEMON;

/** A tile of the view: a saved calc, or one worked out against a meta set (not saved). */
interface KoEntry {
  key: string;
  source: "saved" | "meta";
  side: TeamCalcSide;
  /** The other Pokémon, for its sprite ("Garchomp-Mega-Z"). */
  species: string;
  move: string | null;
  min: number;
  max: number;
  group: KoGroup;
  /** The tooltip: the whole calc line, or the meta set and its hit. */
  title: string;
  /** What changed in your set since a saved calc (calcOutdated). */
  changes: CalcChange[];
  /** Your Pokémon in it — shown beside the other one when the view has the whole team's calcs. */
  owner?: string;
  /** Its Pokémon isn't on the team (saved before calcs left with theirs). */
  isOffTeam?: boolean;
  /** The saved calc itself (none for a meta one). */
  calc?: TeamCalc;
  /** Helping Hand and stat stages it was worked out with (saved calcs only). */
  modifiers?: CalcModifiers;
}

const hasModifiers = (entry: KoEntry) =>
  !!entry.modifiers &&
  (entry.modifiers.helpingHand || !!entry.modifiers.attackStage || !!entry.modifiers.defenseStage);

/** A stage as a chip's text: "+2 Atk", "−1 Def". */
const stageText = ({ stage, stat }: { stage: number; stat: string }) =>
  `${stage > 0 ? "+" : "\u2212"}${Math.abs(stage)} ${stat}`;

/**
 * The boosts a calc was worked out with, as chips — Helping Hand, then the
 * attacker's stage and the defender's (green up, red down) — so a +2 calc
 * reads apart from a neutral one without opening it. One line; an empty
 * one keeps tiles beside a boosted one the same height.
 */
function ModifierChips({ modifiers }: { modifiers?: CalcModifiers }) {
  const text = usePokemonText();
  const chip = "rounded px-1 text-[9px] leading-[14px] font-semibold whitespace-nowrap";
  const stageChip = (stage: { stage: number; stat: string }) => (
    <span
      className={cn(
        chip,
        stage.stage > 0
          ? "bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200"
          : "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200",
      )}
    >
      {stageText(stage)}
    </span>
  );
  return (
    <span className="flex h-3.5 w-full items-center justify-center gap-0.5 overflow-hidden px-0.5">
      {modifiers?.helpingHand && (
        <span
          title={text.move("Helping Hand")}
          className={cn(
            chip,
            "bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200",
          )}
        >
          HH
        </span>
      )}
      {modifiers?.attackStage && stageChip(modifiers.attackStage)}
      {modifiers?.defenseStage && stageChip(modifiers.defenseStage)}
    </span>
  );
}

/** Which damage roll the view reads: the lowest, the middle, the highest. */
export type Roll = "low" | "medium" | "high";
const ROLLS: Roll[] = ["low", "medium", "high"];

/** A hit's damage at a roll: its lowest, the midpoint, or its highest %. */
function rollPercent(min: number, max: number, roll: Roll): number {
  return roll === "low" ? min : roll === "high" ? max : (min + max) / 2;
}

/** Hits to KO at a roll, 4 standing for four or more. */
function rollGroup(entry: Pick<KoEntry, "min" | "max">, roll: Roll): KoGroup {
  return Math.min(4, hitsToKo(rollPercent(entry.min, entry.max, roll))) as KoGroup;
}

/** The HP bar's color by how much is left: plenty, some, little. */
function hpTone(left: number): string {
  if (left > 50) return "bg-green-500";
  if (left > 20) return "bg-amber-400";
  return "bg-red-500";
}

/**
 * One entry as a tile: the other Pokémon, the move, the HP it keeps (a bar)
 * and the damage. Hovering it (tapping, on a phone) opens the whole calc — a
 * saved one as its full line with Remove, a meta one as the set and its hit.
 */
function KoTile({
  entry,
  roll,
  onRemove,
  modifierRow,
}: {
  entry: KoEntry;
  roll: Roll;
  onRemove?: (id: string) => void;
  /** Leaves room for the boost chips (when any tile of the side has some). */
  modifierRow: boolean;
}) {
  const text = usePokemonText();
  const t = useMessages();
  // What's left after the hit at the chosen roll.
  const left = Math.max(0, Math.min(100, 100 - rollPercent(entry.min, entry.max, roll)));
  const why =
    entry.changes.length > 0
      ? t.pokemonCard.calcOutdatedWhy(
          entry.changes.map((change) => t.pokemonCard.calcChanges[change]).join(", "),
        )
      : null;
  const isMeta = entry.source === "meta";
  return (
    <li>
      <Popover.Root>
        <Popover.Trigger
          openOnHover
          delay={250}
          closeDelay={150}
          aria-label={why ? `${entry.title}. ${why}` : entry.title}
          className={cn(
            "relative flex w-24 flex-col items-center gap-0.5 rounded-md py-0.5 text-center hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none data-[popup-open]:bg-zinc-100",
            !isMeta && "border border-zinc-300 bg-raised shadow-sm",
            why && "bg-amber-50 ring-1 ring-amber-400",
          )}
        >
          {why && (
            <span className="absolute -top-1.5 right-0 rounded-full bg-amber-400 px-1 text-[9px] font-semibold text-amber-950">
              {t.pokemonCard.calcOutdated}
            </span>
          )}
          {isMeta && (
            <span className="absolute -top-1.5 left-1 rounded-full bg-zinc-200 px-1 text-[9px] font-semibold tracking-wide text-zinc-600 uppercase">
              {t.pokemonCard.metaTag}
            </span>
          )}
          <NoSpriteTitles>
            {entry.owner ? (
              // Attacker → target, so whose calc it is reads at a glance.
              <span
                className={cn(
                  "flex h-10 items-center justify-center",
                  entry.side === "defensive" && "flex-row-reverse",
                )}
              >
                <span className={cn(entry.isOffTeam && "opacity-40 grayscale")}>
                  <PokemonSprite species={entry.owner} size={38} />
                </span>
                <span aria-hidden className="text-xs text-zinc-500">
                  →
                </span>
                <PokemonSprite species={entry.species} size={38} />
              </span>
            ) : (
              <PokemonSprite species={entry.species} size={40} />
            )}
          </NoSpriteTitles>
          {/* One line, so every tile is the same height; the full name is in the title and popover. */}
          <span
            title={entry.move ? text.move(entry.move) : undefined}
            className="w-full truncate px-1 text-[11px] leading-tight text-zinc-700"
          >
            {entry.move ? text.move(entry.move) : "\u00a0"}
          </span>
          {modifierRow && <ModifierChips modifiers={entry.modifiers} />}
          <span className="h-2 w-[4.5rem] overflow-hidden rounded-full bg-zinc-300">
            <span className={cn("block h-full", hpTone(left))} style={{ width: `${left}%` }} />
          </span>
          <span
            className={cn(
              "text-[11px] font-semibold whitespace-nowrap tabular-nums",
              isMeta ? "text-zinc-600" : "text-zinc-900",
            )}
          >
            {entry.min} – {entry.max}%
          </span>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="bottom" align="center" sideOffset={6} className="z-50">
            <Popover.Popup className="flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 rounded-lg border border-zinc-200 bg-raised p-3 text-xs text-zinc-700 shadow-lg outline-none">
              {entry.calc ? (
                <ul>
                  <TeamCalcRow
                    calc={entry.calc}
                    sprite={null}
                    onRemove={onRemove ? () => onRemove(entry.calc!.id) : undefined}
                  />
                </ul>
              ) : (
                <p className="whitespace-pre-line">{entry.title}</p>
              )}
              <p className="text-zinc-500">
                {t.pokemonCard.hpLeft(Math.round(left), t.pokemonCard.rolls[roll].toLowerCase())}
              </p>
              {entry.isOffTeam && <p className="text-zinc-500">{t.pokemonCard.calcOffTeam}</p>}
              {why && <p className="font-medium text-amber-800">{why}</p>}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </li>
  );
}

/** One side's entries in four columns: OHKO, 2HKO, 3HKO, 4HKO+, the most damage first. */
function KoColumns({
  entries,
  side,
  roll,
  onRemove,
  embedded,
}: {
  entries: KoEntry[];
  side: TeamCalcSide;
  roll: Roll;
  onRemove?: (id: string) => void;
  /** In a panel: the groups one under another, empty ones left out. */
  embedded?: boolean;
}) {
  const t = useMessages();
  const modifierRow = entries.some(hasModifiers);
  return (
    <div className={cn("grid gap-2", embedded ? "grid-cols-1" : "grid-cols-1 md:grid-cols-4")}>
      {KO_GROUPS.map((group) => {
        const inGroup = entries
          .filter((entry) => rollGroup(entry, roll) === group)
          .sort((a, b) => rollPercent(b.min, b.max, roll) - rollPercent(a.min, a.max, roll));
        return (
          // Empty groups take no room where the groups stack (phones, a panel).
          <div
            key={group}
            className={cn(
              "min-w-0 flex-col gap-2",
              inGroup.length > 0 ? "flex" : embedded ? "hidden" : "hidden md:flex",
            )}
          >
            <h5 className={cn("rounded px-2 py-0.5 text-xs font-semibold", SIDE_TONE[side].column)}>
              {t.pokemonCard.koGroups[group - 1]}
              <span className="ml-1 font-normal opacity-70">· {inGroup.length}</span>
            </h5>
            {inGroup.length === 0 ? (
              <p className="px-2 text-xs text-zinc-400">—</p>
            ) : (
              <ul className="flex flex-wrap gap-x-1 gap-y-2.5 pt-1">
                {inGroup.map((entry) => (
                  <KoTile
                    key={entry.key}
                    entry={entry}
                    roll={roll}
                    onRemove={onRemove}
                    modifierRow={modifierRow}
                  />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A saved calc as a tile, or null for a note (or a line with no damage). */
function savedEntry(calc: TeamCalc, mon: ParsedPokemon | null): KoEntry | null {
  const group = calcKoGroup(calc.text);
  const range = calcPercentRange(calc.text);
  const threat = calcThreat(calc);
  if (!group || !range || !threat || !calc.side) return null;
  return {
    key: calc.id,
    source: "saved",
    side: calc.side,
    species: formatSpeciesDisplayName(threat.spriteKey),
    move: calcMove(calc.text),
    min: range.min,
    max: range.max,
    group,
    title: calc.text,
    changes: mon ? calcOutdated(calc, mon) : [],
    calc,
    modifiers: calcModifiers(calc.text),
  };
}

/** A saved calc's tile among the whole team's: it says which of yours it's for. */
function teamEntry(calc: TeamCalc, teamPokemon: ParsedPokemon[]): KoEntry | null {
  const mon = teamPokemon.find((teamMon) => speciesIdentity(teamMon.species) === calc.species);
  const entry = savedEntry(calc, mon ?? null);
  if (!entry) return null;
  const { attacker, defender } = parseCalcLine(calc.text);
  const mine = entry.side === "offensive" ? attacker : defender;
  return {
    ...entry,
    // As the calc names it (its Mega form too).
    owner: mine ? formatSpeciesDisplayName(mine.spriteKey) : mon?.species,
    isOffTeam: !mon,
  };
}

/** A "Clear…" action shown as its own small button (the All view's). */
function ClearButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="flex items-center gap-1 px-2.5 py-0.5 text-xs whitespace-nowrap"
    >
      <Icon name={IconName.Delete} size={14} />
      {children}
    </Button>
  );
}

/** What "Clear" is about to remove: one Pokémon's saved calcs, the whole team's outdated ones, or all of them. */
export type CalcClearTarget =
  { kind: "pokemon"; name: string } | { kind: "changed" } | { kind: "all" };

interface TeamCalcsByKoProps {
  /** The saved calcs to show (already narrowed by a search). */
  calcs: TeamCalc[];
  /** The team's roster — the picker follows its order. */
  teamPokemon: ParsedPokemon[];
  /** The search's terms (parseSearchTerms) — meta calcs are narrowed by them too. */
  searchTerms: string[];
  /** The team's regulation, for the meta calcs. */
  regulationId?: string;
  /** Every saved calc, whatever the search — what "Clear" counts and clears. */
  allCalcs: TeamCalc[];
  /** Whether to show your saved calcs and the meta calcs ("Saved calcs" / "Meta calcs" chips). */
  showSaved: boolean;
  showMeta: boolean;
  onShowSavedChange: (show: boolean) => void;
  onShowMetaChange: (show: boolean) => void;
  /** Asks to clear these saved calcs. */
  onClearCalcs?: (ids: string[], target: CalcClearTarget) => void;
  /** Removes a saved calc — offered in its tile's popover when given. */
  onRemoveCalc?: (id: string) => void;
  /**
   * Inside another view (the Team Builder's panel): the Pokémon shown is
   * `pickedIndex` (the one open there) — no roster picker or phone bar of
   * its own, no sprite or name — and the KO groups one under another.
   */
  embedded?: boolean;
  pickedIndex?: number;
}

/** How one of yours fares against the searched Pokémon: it can OHKO it, it can be OHKO'd by it — each with what says so. */
interface SearchVerdict {
  kos: string[];
  kod: string[];
}

/**
 * The Calcs tab grouped by hits to KO, one of your Pokémon at a time (picked
 * from the roster in the card's header): its offensive and defensive calcs each in
 * OHKO / 2HKO / 3HKO / 4HKO+ columns, the most damage first, with the HP left
 * after the hit. Beside the saved calcs, "meta calcs" — the same both-ways
 * calcs the Threats tab makes against the recent events' most-used
 * Pokémon (their most common set), worked out now and never saved — tagged "Meta"
 * (no card), and left out where a saved calc against that Pokémon exists.
 * Notes follow as text. The "All" pick, which it opens on, has every saved calc of the team at
 * once, each tile showing which of yours it's for — saved ones only, as the
 * whole team's meta calcs would bury them.
 */
export function TeamCalcsByKo({
  calcs,
  teamPokemon,
  searchTerms,
  regulationId,
  allCalcs,
  showSaved,
  showMeta,
  onShowSavedChange,
  onShowMetaChange,
  onClearCalcs,
  onRemoveCalc,
  embedded = false,
  pickedIndex,
}: TeamCalcsByKoProps) {
  const t = useMessages();
  const text = usePokemonText();
  const [picked, setPicked] = useState<number | "all">("all");
  const [roll, setRoll] = useState<Roll>("high");
  const { meta, isLoading: metaLoading } = useMeta(regulationId);
  const { spreads, isLoading: spreadsLoading } = useMetaSpreads(regulationId);

  const rosterIdentities = teamPokemon.map((mon) => speciesIdentity(mon.species));
  const isAll = !embedded && picked === "all";
  const index = Math.min(
    pickedIndex ?? (picked === "all" ? 0 : picked),
    Math.max(0, teamPokemon.length - 1),
  );
  const mon: ParsedPokemon | null = isAll ? null : (teamPokemon[index] ?? null);

  const ownCalcs = isAll
    ? calcs
    : mon
      ? calcs.filter((calc) => calc.species === rosterIdentities[index])
      : [];
  const entryOf = (calc: TeamCalc) =>
    isAll ? teamEntry(calc, teamPokemon) : savedEntry(calc, mon);
  const saved = isAll || showSaved ? ownCalcs.flatMap((calc) => entryOf(calc) ?? []) : [];
  const notes = isAll || showSaved ? ownCalcs.filter((calc) => !entryOf(calc)) : [];
  // What the first "Clear" works on, whatever the search: the picked
  // Pokémon's saved calcs — or, with all shown, those of Pokémon not on the team.
  const clearable = allCalcs.filter((calc) =>
    isAll
      ? calc.species !== null && !rosterIdentities.includes(calc.species)
      : calc.species === rosterIdentities[index],
  );
  // The whole team's, whichever Pokémon is picked.
  const changed = outdatedCalcs(allCalcs, teamPokemon);
  const clearChanged = () =>
    onClearCalcs?.(
      changed.map((calc) => calc.id),
      { kind: "changed" },
    );
  const clearName = mon ? text.species(mon.species) : t.pokemonCard.offTeamPokemon;
  const clearPicked = () =>
    onClearCalcs?.(
      clearable.map((calc) => calc.id),
      { kind: "pokemon", name: clearName },
    );
  const clearAll = () =>
    onClearCalcs?.(
      allCalcs.map((calc) => calc.id),
      { kind: "all" },
    );

  // Meta calcs for the picked Pokémon: each most-used Pokémon's most common set, both ways.
  const metaPokemon = meta ? (meta.official.recent?.pokemon ?? meta.official.pokemon) : [];
  const seen = new Set<string>();
  // One set per Pokémon (a Mega is its own): the first is its most common item.
  const metaSets = metaThreatSets(metaPokemon, { spreads }).filter((set) => {
    if (seen.has(set.species)) return false;
    seen.add(set.species);
    return true;
  });
  const searching = searchTerms.length > 0;
  const matchesSearch = (species: string) =>
    !searching ||
    [species, speciesLabel(text, species)]
      .map(foldForSearch)
      .some((name) => searchTerms.some((term) => name.includes(term)));
  // Searching: every meta Pokémon it names, not only the most-used.
  const searchedSets = searching ? metaSets.filter((set) => matchesSearch(set.species)) : [];
  const sets = !showMeta || !mon ? [] : searching ? searchedSets : metaSets.slice(0, META_POKEMON);

  // Searching: which of yours can OHKO the searched Pokémon, and which it can
  // OHKO — from your saved calcs and its common set.
  const verdicts: SearchVerdict[] = teamPokemon.map(() => ({ kos: [], kod: [] }));
  if (searching) {
    teamPokemon.forEach((_, slot) => {
      for (const calc of calcs) {
        if (calc.species !== rosterIdentities[slot]) continue;
        const entry = savedEntry(calc, null);
        if (!entry || rollGroup(entry, roll) !== 1) continue;
        (entry.side === "offensive" ? verdicts[slot].kos : verdicts[slot].kod).push(calc.text);
      }
    });
    if (searchedSets.length > 0) {
      const team = teamPokemon.map((teamMon) => withSpread(teamMon).pokemon);
      for (const { set, matchups } of threatMatchups(team, searchedSets)) {
        const name = speciesLabel(text, set.species);
        matchups.forEach(({ yours, theirs }, slot) => {
          if (yours && rollPercent(yours.minPercent, yours.maxPercent, roll) >= 100) {
            verdicts[slot].kos.push(
              `${text.move(yours.move)} → ${name} ${yours.minPercent} – ${yours.maxPercent}%`,
            );
          }
          if (theirs && rollPercent(theirs.minPercent, theirs.maxPercent, roll) >= 100) {
            verdicts[slot].kod.push(
              `${name} ${text.move(theirs.move)} ${theirs.minPercent} – ${theirs.maxPercent}%`,
            );
          }
        });
      }
    }
  }
  const savedAgainst = (side: TeamCalcSide) =>
    new Set(
      saved
        .filter((entry) => entry.side === side)
        .map((entry) => normalizeSpeciesKey(entry.species)),
    );
  const metaEntries: KoEntry[] =
    mon && sets.length > 0
      ? threatMatchups([withSpread(mon).pokemon], sets).flatMap(({ set, matchups }) => {
          const [matchup] = matchups;
          if (!matchup || !matchesSearch(set.species)) return [];
          const them = set.pokemon;
          const setLine = [them.item, them.ability, them.nature, them.evs]
            .filter(Boolean)
            .join(" · ");
          return SIDES.flatMap((side): KoEntry[] => {
            const hit = side === "offensive" ? matchup.yours : matchup.theirs;
            if (!hit || hit.maxPercent <= 0) return [];
            if (savedAgainst(side).has(normalizeSpeciesKey(set.species))) return [];
            return [
              {
                key: `meta-${set.id}-${side}`,
                source: "meta",
                side,
                species: set.species,
                move: hit.move,
                min: hit.minPercent,
                max: hit.maxPercent,
                group: Math.min(4, hitsToKo(hit.maxPercent)) as KoGroup,
                title: t.pokemonCard.metaCalcTitle(
                  speciesLabel(text, set.species),
                  setLine,
                  `${text.move(hit.move)} ${hit.minPercent} – ${hit.maxPercent}%`,
                  !set.spreadFromAdmin,
                ),
                changes: [],
              },
            ];
          });
        })
      : [];
  const entries = [...saved, ...metaEntries];
  const metaPending = showMeta && !!mon && (metaLoading || spreadsLoading) && !meta;

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:items-start md:justify-between md:gap-x-4">
          <div className="ml-auto flex min-w-0 items-center gap-3 md:ml-0 md:flex-1">
            {mon && (
              <span className={cn("hidden", !embedded && "md:block")}>
                <PokemonSprite species={mon.species} item={mon.item} size={64} />
              </span>
            )}
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3
                className={cn(
                  "hidden flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm font-semibold tracking-wide text-zinc-700 uppercase",
                  !embedded && "md:flex",
                )}
              >
                {isAll ? t.pokemonCard.allCalcs : mon && text.species(mon.species)}
                {isAll && (
                  <span className="font-normal text-zinc-500 tabular-nums">
                    · {allCalcs.length}
                  </span>
                )}
                {showMeta && mon && (
                  <span className="hidden text-xs font-normal tracking-normal text-zinc-500 normal-case sm:inline">
                    {metaPending
                      ? t.pokemonCard.metaCalcsLoading
                      : t.pokemonCard.metaCalcsHint(META_POKEMON)}
                  </span>
                )}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {mon && (
                  <TogglePill
                    active={showSaved}
                    onClick={() => onShowSavedChange(!showSaved)}
                    className="px-2.5 py-0.5 text-xs"
                  >
                    {t.pokemonCard.savedCalcs}
                  </TogglePill>
                )}
                {mon && (
                  <TogglePill
                    active={showMeta}
                    onClick={() => onShowMetaChange(!showMeta)}
                    className="px-2.5 py-0.5 text-xs"
                    title={t.pokemonCard.metaCalcsHint(META_POKEMON)}
                  >
                    {t.pokemonCard.metaCalcs}
                  </TogglePill>
                )}
                {isAll && onClearCalcs && (
                  <>
                    {changed.length > 0 && (
                      <ClearButton onClick={clearChanged}>
                        {t.pokemonCard.clearChangedCount(changed.length)}
                      </ClearButton>
                    )}
                    {clearable.length > 0 && (
                      <ClearButton onClick={clearPicked}>
                        {t.pokemonCard.clearOffTeamCount(clearable.length)}
                      </ClearButton>
                    )}
                    {allCalcs.length > 0 && (
                      <ClearButton onClick={clearAll}>{t.pokemonCard.clearCalcs}</ClearButton>
                    )}
                  </>
                )}
                {mon && onClearCalcs && (
                  <RowActionsMenu
                    label={t.pokemonCard.calcOptions}
                    extraActions={[
                      {
                        label: t.pokemonCard.clearPokemonCalcs(clearName),
                        icon: IconName.Delete,
                        onClick: clearPicked,
                        disabled: clearable.length === 0,
                      },
                      {
                        label: t.pokemonCard.clearChangedCalcs,
                        icon: IconName.Delete,
                        onClick: clearChanged,
                        disabled: changed.length === 0,
                      },
                      {
                        label: t.pokemonCard.clearCalcs,
                        icon: IconName.Delete,
                        onClick: clearAll,
                        disabled: allCalcs.length === 0,
                      },
                    ]}
                  />
                )}
              </div>
            </div>
          </div>
          <div className="contents md:ml-auto md:flex md:flex-col md:items-end md:gap-1.5">
            <div className="contents md:flex md:flex-wrap md:items-center md:justify-end md:gap-x-6 md:gap-y-2">
              <div
                role="radiogroup"
                aria-label={t.pokemonCard.roll}
                className="order-first flex items-center gap-1 md:order-none"
              >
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
              <div
                className={cn("hidden gap-1.5 md:flex md:flex-wrap", embedded && "md:hidden")}
                role="radiogroup"
                aria-label={t.pokemonCard.calcsPickPokemon}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isAll}
                  title={t.pokemonCard.allCalcs}
                  onClick={() => setPicked("all")}
                  className={cn(
                    "flex h-11 items-center rounded-xl border-2 border-zinc-200 bg-raised px-3 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400",
                    isAll && "ring-2 ring-chrome-800 ring-offset-2",
                  )}
                >
                  {t.pokemonCard.all}
                </button>
                {teamPokemon.map((teamMon, choice) => {
                  const { kos, kod } = verdicts[choice];
                  const name = text.species(teamMon.species);
                  const label = [
                    name,
                    kos.length > 0 && `${t.pokemonCard.searchKos}: ${kos.join("; ")}`,
                    kod.length > 0 && `${t.pokemonCard.searchKod}: ${kod.join("; ")}`,
                  ]
                    .filter(Boolean)
                    .join("\n");
                  return (
                    <button
                      key={`${teamMon.species}-${choice}`}
                      type="button"
                      role="radio"
                      aria-checked={!isAll && choice === index}
                      aria-label={label}
                      title={label}
                      onClick={() => setPicked(choice)}
                      className={cn(
                        "relative flex h-11 w-11 items-center justify-center rounded-xl border-2 bg-raised transition-colors",
                        kos.length > 0 && kod.length > 0
                          ? "border-t-green-500 border-r-red-500 border-b-red-500 border-l-green-500"
                          : kos.length > 0
                            ? "border-green-500 bg-green-100 dark:bg-green-950"
                            : kod.length > 0
                              ? "border-red-500 bg-red-100 dark:bg-red-950"
                              : "border-zinc-200 hover:border-zinc-400",
                        !isAll && choice === index && "ring-2 ring-chrome-800 ring-offset-2",
                      )}
                    >
                      <PokemonSprite species={teamMon.species} item={teamMon.item} size={36} />
                    </button>
                  );
                })}
              </div>
            </div>
            {searching && searchedSets.length + calcs.length > 0 && (
              <p className="order-last flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 md:order-none md:w-auto md:justify-end">
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border-2 border-green-500 bg-green-100" />
                  {t.pokemonCard.searchKosLegend}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border-2 border-red-500 bg-red-100" />
                  {t.pokemonCard.searchKodLegend}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border-2 border-t-green-500 border-r-red-500 border-b-red-500 border-l-green-500" />
                  {t.pokemonCard.searchBothLegend}
                </span>
              </p>
            )}
          </div>
        </div>
        {entries.length === 0 && notes.length === 0 && (
          <p className="text-sm text-zinc-500">
            {searchTerms.length > 0 ? t.pokemonCard.noMatchingCalcs : t.pokemonCard.noCalcsYet}
          </p>
        )}
        {SIDES.map((side) => {
          const sideEntries = entries.filter((entry) => entry.side === side);
          if (sideEntries.length === 0) return null;
          return (
            <div
              key={side}
              className={cn("flex flex-col gap-2 rounded-r-lg p-2.5", SIDE_TONE[side].panel)}
            >
              <h4
                className={cn(
                  "flex flex-wrap items-center gap-x-2 text-xs font-semibold tracking-wide uppercase",
                  SIDE_TONE[side].heading,
                )}
              >
                {side === "offensive" ? t.pokemonCard.offensiveCalcs : t.pokemonCard.defensiveCalcs}
                <span className="font-normal tracking-normal normal-case">
                  {mon &&
                    (side === "offensive"
                      ? t.pokemonCard.offensiveDirection(text.species(mon.species))
                      : t.pokemonCard.defensiveDirection(text.species(mon.species)))}
                </span>
              </h4>
              <KoColumns
                entries={sideEntries}
                side={side}
                roll={roll}
                onRemove={onRemoveCalc}
                embedded={embedded}
              />
            </div>
          );
        })}
        {notes.length > 0 && (
          <div className="flex flex-col">
            <h4 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              {t.opponentCard.notes}
            </h4>
            <ul className="flex flex-col divide-y divide-zinc-200">
              {notes.map((calc) => (
                <TeamCalcRow
                  key={calc.id}
                  calc={calc}
                  onRemove={onRemoveCalc ? () => onRemoveCalc(calc.id) : undefined}
                />
              ))}
            </ul>
          </div>
        )}
      </section>
      {!embedded && (
        <MobileCalcsRosterBar
          teamPokemon={teamPokemon}
          verdicts={verdicts}
          selected={isAll ? "all" : index}
          onSelect={setPicked}
        />
      )}
    </div>
  );
}

/**
 * Phones (below md): the roster as a bar fixed to the bottom of the screen,
 * like the Matchup Planner's and the Damage Calculator's, in place of the
 * picker in the header — with the same search highlights (green: can OHKO
 * the searched Pokémon, red: can be OHKO'd by it). Publishes its height as
 * --calc-bar-height, which the <body> adds to its bottom padding (see
 * layout.tsx), so the page's end scrolls out from under it.
 */
function MobileCalcsRosterBar({
  teamPokemon,
  verdicts,
  selected,
  onSelect,
}: {
  teamPokemon: ParsedPokemon[];
  verdicts: SearchVerdict[];
  selected: number | "all";
  onSelect: (pick: number | "all") => void;
}) {
  const t = useMessages();
  const text = usePokemonText();
  const barRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const setHeight = () => root.style.setProperty("--calc-bar-height", `${el.offsetHeight}px`);
    setHeight();
    // Also on every size change (rotating, crossing md, where it's hidden: 0).
    const observer = new ResizeObserver(setHeight);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.setProperty("--calc-bar-height", "0px");
    };
  }, []);

  return (
    <nav
      ref={barRef}
      aria-label={t.pokemonCard.calcsPickPokemon}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-chrome-700 bg-chrome-800 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div role="radiogroup" className="flex items-center justify-center gap-2 px-3 py-3">
        <button
          type="button"
          role="radio"
          aria-checked={selected === "all"}
          aria-label={t.pokemonCard.allCalcs}
          onClick={() => onSelect("all")}
          className={cn(
            "flex aspect-square max-w-16 min-w-0 flex-1 items-center justify-center rounded-lg border-2 text-xs font-medium text-chrome-100",
            selected === "all"
              ? "border-chrome-100 ring-2 ring-chrome-100 ring-offset-2 ring-offset-chrome-800"
              : "border-chrome-500",
          )}
        >
          {t.pokemonCard.all}
        </button>
        {teamPokemon.map((mon, choice) => {
          const { kos, kod } = verdicts[choice];
          const name = text.species(mon.species);
          return (
            <div
              key={`${mon.species}-${choice}`}
              className="relative aspect-square max-w-16 min-w-0 flex-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={choice === selected}
                aria-label={[
                  name,
                  kos.length > 0 && `${t.pokemonCard.searchKos}: ${kos.join("; ")}`,
                  kod.length > 0 && `${t.pokemonCard.searchKod}: ${kod.join("; ")}`,
                ]
                  .filter(Boolean)
                  .join(". ")}
                onClick={() => onSelect(choice)}
                className={cn(
                  "relative block h-full w-full overflow-hidden rounded-lg border-2 bg-chrome-100/50 transition-colors",
                  kos.length > 0 && kod.length > 0
                    ? "border-t-green-400 border-r-red-400 border-b-red-400 border-l-green-400"
                    : kos.length > 0
                      ? "border-green-400 bg-green-200/70"
                      : kod.length > 0
                        ? "border-red-400 bg-red-200/70"
                        : choice === selected
                          ? "border-chrome-100"
                          : "border-transparent",
                  choice === selected &&
                    "ring-2 ring-chrome-100 ring-offset-2 ring-offset-chrome-800",
                )}
              >
                <span className="absolute inset-0.5">
                  <PokemonSprite species={mon.species} fill icon />
                </span>
              </button>
              {mon.item && (
                <span className="pointer-events-none absolute -right-1 -bottom-1">
                  <ItemIcon item={mon.item} size={18} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
