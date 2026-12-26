"use client";

import { PokemonSprite } from "../PokemonSprite";
import { useMessages, usePokemonText } from "@/hooks/useLanguage";
import { useMeta } from "@/hooks/useMeta";
import { useMetaSpreads } from "@/hooks/useMetaSpreads";
import {
  freeStatPoints,
  metaThreatSets,
  statPointBenchmarks,
  withBenchmark,
  type Benchmark,
} from "@/lib/threats";
import { speciesLabel } from "@/lib/species/speciesLabel";
import { megaFormSpecies } from "@/lib/species/megaForm";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { parseStatPoints } from "@/lib/stats/calculateFinalStats";
import movesData from "@/data/moves.json";
import type { MoveData } from "@/types/damage";
import { cn } from "@/lib/utils";
import type { ParsedPokemon, StatKey } from "@/types";

const SPEED_ITEMS = new Set(["Choice Scarf", "Iron Ball", "Quick Powder"]);
const MOVES = movesData as unknown as Record<string, MoveData>;
const moveCategory = (move: string) => MOVES[normalizeSpeciesKey(move)]?.category ?? null;

/** The meta Pokémon the benchmarks are worked out against (most used first). */
const BENCHMARK_POKEMON = 20;

const STAT_LABEL: Record<StatKey, string> = {
  hp: "HP",
  atk: "Atk",
  def: "Def",
  spa: "SpA",
  spd: "SpD",
  spe: "Spe",
};

interface StatBenchmarksProps {
  pokemon: ParsedPokemon;
  regulationId: string;
  /** Puts the Pokémon with the benchmark's points added in the slot. */
  onApply: (pokemon: ParsedPokemon) => void;
}

/**
 * Under the Stat Points table: what a few more points would buy against the
 * metagame's most-used sets — "+4 SpA → OHKO Rillaboom" — each with Apply
 * when the free points cover it (see statPointBenchmarks).
 */
export function StatBenchmarks({ pokemon, regulationId, onApply }: StatBenchmarksProps) {
  const t = useMessages();
  const text = usePokemonText();
  const { meta } = useMeta(regulationId);
  const { spreads } = useMetaSpreads(regulationId);
  if (!meta || !pokemon.moves?.some(Boolean)) return null;

  const metaPokemon = meta.official.recent?.pokemon ?? meta.official.pokemon;
  // One set per Pokémon (its most common item).
  const seen = new Set<string>();
  const sets = metaThreatSets(metaPokemon, { spreads })
    .filter((set) => {
      if (seen.has(set.species)) return false;
      seen.add(set.species);
      return true;
    })
    .slice(0, BENCHMARK_POKEMON);
  const benchmarks = statPointBenchmarks(pokemon, sets);
  const free = freeStatPoints(pokemon);
  const copy = t.teamBuilder.benchmarks;

  /**
   * Their set as far as the benchmark goes, like a calc line: the nature, the
   * points in the stats that matter (Speed to outspeed; their attack to
   * survive; HP and the defense you hit to KO) and the item (not a Mega
   * Stone: the name says Mega) — "Jolly 32 Spe Mega Garchomp Z".
   */
  const setLabel = (benchmark: Benchmark) => {
    const them = benchmark.set.pokemon;
    const sp = parseStatPoints(them.evs);
    const hitCategory = benchmark.move ? moveCategory(benchmark.move) : null;
    const stats: StatKey[] =
      benchmark.kind === "outspeed"
        ? ["spe"]
        : benchmark.kind === "survive"
          ? [hitCategory === "Physical" ? "atk" : "spa"]
          : ["hp", hitCategory === "Physical" ? "def" : "spd"];
    // For Speed only an item that changes it (Choice Scarf, Iron Ball).
    const item =
      them.item &&
      !megaFormSpecies(them.species, them.item) &&
      (benchmark.kind !== "outspeed" || SPEED_ITEMS.has(them.item))
        ? text.item(them.item)
        : null;
    return [
      item,
      them.nature && text.nature(them.nature),
      stats.map((stat) => `${sp[stat]} ${STAT_LABEL[stat]}`).join(" / "),
      speciesLabel(text, benchmark.set.species),
    ]
      .filter(Boolean)
      .join(" ");
  };

  const goal = (benchmark: Benchmark) => {
    const name = setLabel(benchmark);
    const move = benchmark.move ? text.move(benchmark.move) : "";
    switch (benchmark.kind) {
      case "ohko":
        return copy.ohko(name, move);
      case "twoHko":
        return copy.twoHko(name, move);
      case "survive":
        return copy.survive(name, move);
      case "outspeed":
        return copy.outspeed(name, benchmark.theirSpeed ?? 0);
    }
  };

  return (
    <section aria-label={copy.title} className="mt-3 border-t border-zinc-200 pt-3">
      <h4 className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold tracking-wide text-zinc-600 uppercase">
        {copy.title}
        <span className="font-normal tracking-normal text-zinc-500 normal-case">
          {copy.hint(BENCHMARK_POKEMON, free)}
        </span>
      </h4>
      {benchmarks.length === 0 ? (
        <p className="mt-2 text-xs text-zinc-500">{copy.none}</p>
      ) : (
        <ul className="mt-1.5 flex flex-col">
          {benchmarks.map((benchmark) => {
            const fits = benchmark.cost <= free;
            const points = (Object.entries(benchmark.add) as [StatKey, number][])
              .map(([stat, value]) => `+${value} ${STAT_LABEL[stat]}`)
              .join(" ");
            return (
              <li
                key={`${benchmark.set.id}-${benchmark.kind}`}
                className="flex items-center gap-2 border-b border-zinc-100 py-1 text-xs last:border-b-0"
              >
                <span className="relative h-7 w-7 shrink-0">
                  <PokemonSprite species={benchmark.set.species} fill icon />
                </span>
                <span className="w-24 shrink-0 font-semibold text-zinc-900 tabular-nums">
                  {points}
                </span>
                <span className="min-w-0 flex-1 text-zinc-700">
                  {goal(benchmark)}
                  {benchmark.percent && (
                    <span className="ml-1.5 text-zinc-500 tabular-nums">
                      {benchmark.percent[0]} – {benchmark.percent[1]}%
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  disabled={!fits}
                  onClick={() => onApply(withBenchmark(pokemon, benchmark))}
                  title={fits ? copy.applyHint(points) : copy.needsFree(benchmark.cost, free)}
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                    fits
                      ? "border-zinc-300 text-zinc-700 hover:border-zinc-500 hover:text-zinc-900"
                      : "cursor-not-allowed border-zinc-200 text-zinc-400",
                  )}
                >
                  {copy.apply}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
