import { describe, expect, it } from "vitest";
import type { ParsedPokemon } from "@/types";
import type { MetaThreatSet } from "./metaSets";
import { threatMatchups } from "./analyzeThreats";
import { freeStatPoints, statPointBenchmarks, withBenchmark } from "./benchmarks";

function set(pokemon: ParsedPokemon): MetaThreatSet {
  return {
    id: `${pokemon.species}|${pokemon.item ?? ""}`,
    species: pokemon.species,
    pokemon,
    spreadFromAdmin: true,
    share: 1,
    usage: 0.5,
    winRate: 0.5,
  } as MetaThreatSet;
}

const GARCHOMP = set({
  species: "Garchomp",
  item: "Life Orb",
  ability: "Rough Skin",
  nature: "Jolly",
  evs: "2 HP / 32 Atk / 32 Spe",
  moves: ["Earthquake", "Dragon Claw"],
});

describe("statPointBenchmarks", () => {
  it("finds the fewest points for each result, and they hold once added", () => {
    const chomp: ParsedPokemon = {
      species: "Garchomp",
      ability: "Rough Skin",
      nature: "Adamant",
      evs: "0 HP / 0 Atk / 0 Spe",
      moves: ["Dragon Claw"],
    };
    const found = statPointBenchmarks(chomp, [GARCHOMP], { limit: 20 });
    expect(found.length).toBeGreaterThan(0);
    for (const benchmark of found) {
      const built = withBenchmark(chomp, benchmark);
      const [matchup] = threatMatchups([built], [benchmark.set])[0].matchups;
      if (benchmark.kind === "outspeed")
        expect(matchup.yourSpeed).toBeGreaterThan(matchup.theirSpeed);
      if (benchmark.kind === "ohko") expect(matchup.yours!.minPercent).toBeGreaterThanOrEqual(100);
      if (benchmark.kind === "twoHko") expect(matchup.yours!.minPercent).toBeGreaterThanOrEqual(50);
      if (benchmark.kind === "survive") expect(matchup.theirs!.maxPercent).toBeLessThan(100);
      // One point fewer doesn't do it (for single-stat benchmarks).
      const [stat] = Object.keys(benchmark.add);
      if (Object.keys(benchmark.add).length === 1 && benchmark.cost > 1) {
        const less = withBenchmark(chomp, { ...benchmark, add: { [stat]: benchmark.cost - 1 } });
        const [before] = threatMatchups([less], [benchmark.set])[0].matchups;
        if (benchmark.kind === "outspeed")
          expect(before.yourSpeed).toBeLessThanOrEqual(before.theirSpeed);
        if (benchmark.kind === "ohko") expect(before.yours!.minPercent).toBeLessThan(100);
      }
    }
  });

  it("skips results the set already has", () => {
    const maxed: ParsedPokemon = {
      species: "Garchomp",
      ability: "Rough Skin",
      nature: "Jolly",
      item: "Choice Scarf",
      evs: "32 Spe",
      moves: ["Earthquake"],
    };
    expect(statPointBenchmarks(maxed, [GARCHOMP]).some((b) => b.kind === "outspeed")).toBe(false);
  });

  it("counts the free points", () => {
    expect(freeStatPoints({ species: "Garchomp", evs: "32 Atk / 32 Spe" })).toBe(2);
  });
});
