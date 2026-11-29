"use client";

import { useEffect, useState } from "react";
import { TextAction, TogglePill } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { IconName } from "@/enums";
import { cn } from "@/lib/utils";
import { useTeamLibrary } from "@/hooks/useTeamLibrary";
import { fetchPokepaste } from "@/lib/pokepaste/fetchPokepaste";
import { parseTeam } from "@/lib/parseTeam";
import {
  isMetaForm,
  libraryTeamsWith,
  MIN_SHARED_WITH_COMMON,
  normalizedStatPoints,
  similarLibraryTeams,
  spreadFamilies,
  spreadSuggestions,
  type PasteSet,
  type SpreadSuggestion,
} from "@/lib/meta/spreadSuggestions";
import type { ParsedPokemon } from "@/types";

/** Pastes read of teams like the common ones (all of them, nearly always). */
const SIMILAR_LIMIT = 100;
/** Pastes read with "All pastes": the newest. */
const ALL_LIMIT = 40;
/** Pastes read at once. */
const CONCURRENCY = 6;
/** Spread families shown. */
const SHOWN = 6;
/** Exact spreads listed in an opened family. */
const VARIANTS_SHOWN = 6;

/** Each paste read once per session: its Pokémon, or null when it couldn't be read. */
const pasteCache = new Map<string, Promise<ParsedPokemon[] | null>>();

function readPaste(url: string): Promise<ParsedPokemon[] | null> {
  let request = pasteCache.get(url);
  if (!request) {
    request = fetchPokepaste(url)
      .then((data) => parseTeam(data.paste))
      .catch(() => null);
    pasteCache.set(url, request);
  }
  return request;
}

interface SpreadSuggestionsProps {
  regulationId: string;
  species: string;
  /** The item's set being edited, if any — suggestions run on it are counted. */
  item?: string;
  /** The nature's spread being edited, if any — only spreads with that nature are listed. */
  nature?: string;
  /** The meta's common teams (their species) — the pastes read are of teams like the ones with this Pokémon. */
  commonTeams: string[][];
  /** The spread being edited now, to mark the suggestion it matches. */
  current?: { nature?: string; evs?: string };
  onUse: (spread: { nature: string; evs: string }) => void;
}

/**
 * The spreads a meta Pokémon actually runs, from the Team Library pastes
 * (with Stat Points) of teams like the meta's common teams with it — or, on
 * request, its newest pastes of any team (see src/lib/meta/spreadSuggestions.ts).
 * The owners' own pastes rank first, then the most common; for an item's set,
 * the ones with that item ahead. "Use" puts one in the editor; saving stays
 * the admin's call.
 */
export function SpreadSuggestions({
  regulationId,
  species,
  item,
  nature,
  commonTeams,
  current,
  onUse,
}: SpreadSuggestionsProps) {
  const { library, isLoading: libraryLoading, failed } = useTeamLibrary(regulationId);
  // Teams like the meta's common ones by default; every paste of it only when asked.
  const [allPastes, setAllPastes] = useState(false);
  const similar = library ? similarLibraryTeams(library.teams, species, commonTeams) : [];
  const teams = (allPastes && library ? libraryTeamsWith(library.teams, species) : similar).slice(
    0,
    allPastes ? ALL_LIMIT : SIMILAR_LIMIT,
  );
  const urls = teams.map((team) => team.pokepaste!);
  const ownerUrls = new Set(
    teams.filter((team) => team.pasteSource === "owner").map((team) => team.pokepaste!),
  );
  const urlsKey = `${species}|${urls.join(",")}`;
  const where = allPastes
    ? `newest Team Library pastes of ${species}`
    : `pastes of teams like the meta's common ${species} teams (${MIN_SHARED_WITH_COMMON}+ of 6 alike)`;
  const ownerCount = ownerUrls.size;
  // The sets read so far, for the Pokémon and pastes they were read for.
  const [read, setRead] = useState<{ key: string; sets: PasteSet[]; done: number } | null>(null);

  useEffect(() => {
    if (urls.length === 0) return;
    let cancelled = false;
    const sets: PasteSet[] = [];
    let done = 0;
    let next = 0;
    async function worker() {
      while (next < urls.length && !cancelled) {
        const url = urls[next++];
        const pokemon = await readPaste(url);
        const mon = pokemon?.find((candidate) => isMetaForm(candidate, species));
        if (mon) sets.push({ pokemon: mon, byOwner: ownerUrls.has(url) });
        done += 1;
        if (!cancelled) setRead({ key: urlsKey, sets: [...sets], done });
      }
    }
    void Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return () => {
      cancelled = true;
    };
    // urlsKey stands for urls and species.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlsKey]);

  const own = read?.key === urlsKey ? read : null;
  const families = own
    ? spreadFamilies(spreadSuggestions(own.sets, item), item).filter(
        (family) => !nature || family.nature.toLowerCase() === nature.toLowerCase(),
      )
    : [];
  // The families opened to their exact spreads.
  const [opened, setOpened] = useState<string[]>([]);
  const currentEvs = normalizedStatPoints(current?.evs);
  const isReading = urls.length > 0 && (own?.done ?? 0) < urls.length;

  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
        Suggested spreads
      </h3>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-xs text-zinc-500">
          {libraryLoading
            ? "Loading the Team Library…"
            : failed
              ? "Couldn't load the Team Library."
              : urls.length === 0
                ? allPastes
                  ? `No Team Library pastes of ${species} with Stat Points yet.`
                  : `No pastes with Stat Points of teams like the meta's common ${species} teams.`
                : `${isReading ? `Reading ${own?.done ?? 0}/${urls.length} ` : `From ${urls.length} `}${where} · ${ownerCount} by their owner (ranked first).`}
        </p>
        <div className="flex gap-1.5">
          <TogglePill
            active={!allPastes}
            onClick={() => setAllPastes(false)}
            className="px-2.5 py-0.5 text-xs"
          >
            Like common teams{library ? ` · ${similar.length}` : ""}
          </TogglePill>
          <TogglePill
            active={allPastes}
            onClick={() => setAllPastes(true)}
            className="px-2.5 py-0.5 text-xs"
          >
            All pastes
          </TogglePill>
        </div>
      </div>
      {families.length > 0 && (
        <ul className="flex flex-col divide-y divide-zinc-100 rounded-lg border border-zinc-200 p-1">
          {families.slice(0, SHOWN).map((family) => {
            const best = family.spreads[0];
            const isOpen = opened.includes(family.key);
            const variants = family.spreads.length;
            return (
              <li key={family.key} className="flex flex-col py-0.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md px-2 py-1 text-sm">
                  {variants > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setOpened((keys) =>
                          isOpen ? keys.filter((key) => key !== family.key) : [...keys, family.key],
                        )
                      }
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Hide" : "Show"} its ${variants} spreads`}
                      className="-ml-1 rounded text-zinc-500 hover:text-zinc-800"
                    >
                      <Icon
                        name={IconName.ExpandMore}
                        size={16}
                        className={cn("transition-transform", !isOpen && "-rotate-90")}
                      />
                    </button>
                  ) : (
                    <span className="-ml-1 w-4" />
                  )}
                  <span className="font-medium text-zinc-900">{family.nature}</span>
                  <span className="min-w-0 flex-1 truncate text-zinc-700">{family.label}</span>
                  <Counts suggestion={family} item={item} variants={variants} />
                </div>
                {/* Closed: its best-backed spread, to use. Open: each of its spreads. */}
                {(isOpen ? family.spreads.slice(0, VARIANTS_SHOWN) : [best]).map((spread) => (
                  <SpreadRow
                    key={spread.evs}
                    spread={spread}
                    item={item}
                    showCounts={isOpen}
                    isCurrent={
                      spread.evs === currentEvs &&
                      spread.nature.toLowerCase() === current?.nature?.toLowerCase()
                    }
                    onUse={() => onUse({ nature: spread.nature, evs: spread.evs })}
                  />
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** "4 pastes · 3 by owner · 2 with Choice Scarf · 2 spreads". */
function Counts({
  suggestion,
  item,
  variants,
}: {
  suggestion: Pick<SpreadSuggestion, "count" | "byOwner" | "withItem">;
  item?: string;
  variants?: number;
}) {
  return (
    <span className="text-xs text-zinc-500 tabular-nums">
      {suggestion.count} {suggestion.count === 1 ? "paste" : "pastes"}
      {suggestion.byOwner > 0 && ` · ${suggestion.byOwner} by owner`}
      {item && suggestion.withItem > 0 && ` · ${suggestion.withItem} with ${item}`}
      {variants !== undefined && variants > 1 && ` · ${variants} spreads`}
    </span>
  );
}

/** One exact spread under its family, with Use (or "In use"). */
function SpreadRow({
  spread,
  item,
  showCounts,
  isCurrent,
  onUse,
}: {
  spread: SpreadSuggestion;
  item?: string;
  showCounts: boolean;
  isCurrent: boolean;
  onUse: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md py-0.5 pr-2 pl-8 text-sm">
      <span className="min-w-0 flex-1 truncate text-zinc-600 tabular-nums">{spread.evs}</span>
      {showCounts && <Counts suggestion={spread} item={item} />}
      {isCurrent ? (
        <span className="text-xs font-medium text-green-700">In use</span>
      ) : (
        <TextAction className="text-xs" onClick={onUse}>
          Use
        </TextAction>
      )}
    </div>
  );
}
