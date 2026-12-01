import { describe, expect, it } from "vitest";
import type { ParsedPokemon, TeamCombination } from "@/types";
import type { MetaThreatSet } from "./metaSets";
import { hasCombination, suggestCombinations } from "./suggestCombinations";

function set(pokemon: ParsedPokemon, usage = 0.3): MetaThreatSet {
  return {
    id: `${pokemon.species}|${pokemon.item ?? ""}`,
    species: pokemon.species,
    pokemon,
    spreadFromAdmin: true,
    share: 1,
    usage,
    winRate: 0.5,
  } as MetaThreatSet;
}

const SETS = [
  set({
    species: "Garchomp",
    item: "Life Orb",
    ability: "Rough Skin",
    nature: "Jolly",
    evs: "2 HP / 32 Atk / 32 Spe",
    moves: ["Earthquake", "Dragon Claw"],
  }),
  set(
    {
      species: "Incineroar",
      item: "Sitrus Berry",
      ability: "Intimidate",
      nature: "Careful",
      evs: "32 HP / 16 Def / 18 SpD",
      moves: ["Flare Blitz", "Fake Out", "Knock Off"],
    },
    0.4,
  ),
];

const mon = (species: string, moves: string[], extra: Partial<ParsedPokemon> = {}) => ({
  species,
  moves,
  nature: "Modest",
  evs: "32 HP / 32 SpA",
  ...extra,
});

// Milotic answers both common sets (Water vs Incineroar, Ice vs Garchomp); the Pikachu barely matter.
const TEAM: ParsedPokemon[] = [
  mon("Milotic", ["Scald", "Ice Beam"]),
  mon("Pikachu", ["Thunderbolt"]),
  mon("Pikachu", ["Thunderbolt"]),
  mon("Whimsicott", ["Moonblast", "Tailwind"], { ability: "Prankster" }),
  mon("Incineroar", ["Fake Out", "Flare Blitz"], {
    ability: "Intimidate",
    nature: "Adamant",
    evs: "32 HP / 32 Atk",
  }),
  mon("Pikachu", ["Thunderbolt"]),
];

describe("suggestCombinations", () => {
  const suggestions = suggestCombinations(TEAM, SETS);

  it("suggests a few fours split into two leads and two backs, each lead different", () => {
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(3);
    for (const suggestion of suggestions) {
      expect(new Set([...suggestion.lead, ...suggestion.back]).size).toBe(4);
    }
    const leads = suggestions.map((s) => [...s.lead].sort().join());
    expect(new Set(leads).size).toBe(leads.length);
  });

  it("brings the answers to the common sets", () => {
    for (const suggestion of suggestions) {
      expect([...suggestion.lead, ...suggestion.back]).toContain(0);
    }
  });

  it("names what the lead does on turn one", () => {
    const withFakeOut = suggestions.find((s) => s.lead.includes(4));
    if (withFakeOut) {
      expect(withFakeOut.leadRoles.map((r) => r.role)).toContain("fakeOut");
    }
  });

  it("needs four Pokémon and some sets", () => {
    expect(suggestCombinations(TEAM.slice(0, 3), SETS)).toEqual([]);
    expect(suggestCombinations(TEAM, [])).toEqual([]);
  });

  it("knows a suggestion that's already saved", () => {
    const [first] = suggestions;
    const saved: TeamCombination = {
      id: "x",
      leadPair: [first.lead[1], first.lead[0]],
      backPair: [first.back[0], first.back[1]],
      leadMega: [false, false],
      backMega: [false, false],
      notes: "",
    };
    expect(hasCombination([saved], first)).toBe(true);
    expect(hasCombination([], first)).toBe(false);
  });
});

describe("suggestCombinations with two Mega Stone holders", () => {
  const team: ParsedPokemon[] = [
    mon("Charizard", ["Heat Wave", "Solar Beam"], {
      item: "Charizardite Y",
      nature: "Timid",
      evs: "32 SpA / 32 Spe",
    }),
    mon("Gengar", ["Shadow Ball", "Sludge Bomb"], {
      item: "Gengarite",
      nature: "Timid",
      evs: "32 SpA / 32 Spe",
    }),
    mon("Milotic", ["Scald", "Ice Beam"]),
    mon("Whimsicott", ["Moonblast", "Tailwind"], { ability: "Prankster" }),
    mon("Incineroar", ["Fake Out", "Flare Blitz"], {
      ability: "Intimidate",
      nature: "Adamant",
      evs: "32 HP / 32 Atk",
    }),
    mon("Pikachu", ["Thunderbolt"]),
  ];

  it("Mega Evolves one of the four, never a Pokémon left at home", () => {
    for (const suggestion of suggestCombinations(team, SETS)) {
      const four = [...suggestion.lead, ...suggestion.back];
      if (four.includes(0) || four.includes(1)) {
        expect(suggestion.mega).not.toBeNull();
        expect(four).toContain(suggestion.mega);
      } else {
        expect(suggestion.mega).toBeNull();
      }
    }
  });
});
