import { describe, expect, it } from "vitest";
import { isSameSet, setsFromOwnTeams } from "./teamSets";
import type { ParsedPokemon, Team } from "@/types";

const INCINEROAR: ParsedPokemon = {
  species: "Incineroar",
  item: "Sitrus Berry",
  ability: "Intimidate",
  nature: "Careful",
  evs: "32 HP / 16 Def / 14 SpD / 4 Spe",
  moves: ["Fake Out", "Flare Blitz", "Throat Chop", "Parting Shot"],
};

function team(id: string, name: string, pokemon: ParsedPokemon[], extra: Partial<Team> = {}) {
  return { id, name, pokemon, updatedAt: "2026-11-01T00:00:00Z", ...extra } as Team;
}

describe("setsFromOwnTeams", () => {
  const teams = [
    team("a", "Ychutte balance", [INCINEROAR], { updatedAt: "2026-11-20T00:00:00Z" }),
    team("b", "Camilo team", [{ ...INCINEROAR }], { updatedAt: "2026-11-25T00:00:00Z" }),
    team("c", "Old rain", [{ ...INCINEROAR, item: "Chople Berry" }], {
      updatedAt: "2026-11-28T00:00:00Z",
      archivedAt: "2026-11-28T00:00:00Z",
    }),
    team("d", "Bulky", [{ ...INCINEROAR, nature: "Impish" }], {
      updatedAt: "2026-10-01T00:00:00Z",
    }),
    team("e", "Draft", [{ species: "Incineroar", moves: [] }]),
    team("g", "No points", [{ ...INCINEROAR, evs: undefined, nature: "Hardy" }]),
    team("f", "Being built", [{ ...INCINEROAR, nature: "Adamant" }]),
  ];

  it("lists each set once with its teams, active and recent first, leaving out the team being built", () => {
    const sets = setsFromOwnTeams(teams, "Incineroar", "f");
    expect(
      sets.map((set) => [set.pokemon.nature, set.pokemon.item, set.teams, set.archived]),
    ).toEqual([
      ["Careful", "Sitrus Berry", ["Camilo team", "Ychutte balance"], false],
      ["Impish", "Sitrus Berry", ["Bulky"], false],
      ["Careful", "Chople Berry", ["Old rain"], true],
    ]);
  });

  it("matches a Mega by its base species", () => {
    const charizard = {
      species: "Charizard",
      item: "Charizardite Y",
      evs: "32 SpA",
      moves: ["Heat Wave"],
    };
    expect(setsFromOwnTeams([team("a", "Sun", [charizard])], "Charizard-Mega-Y")).toHaveLength(1);
  });

  it("knows the set a slot already holds", () => {
    expect(isSameSet({ ...INCINEROAR }, INCINEROAR)).toBe(true);
    expect(isSameSet({ ...INCINEROAR, evs: "32 HP" }, INCINEROAR)).toBe(false);
    // The moves in another order, the Stat Points written with zeros: the same set.
    expect(
      isSameSet(
        {
          ...INCINEROAR,
          evs: "32 HP / 0 Atk / 16 Def / 0 SpA / 14 SpD / 4 Spe",
          moves: ["Parting Shot", "Fake Out", "Throat Chop", "Flare Blitz"],
        },
        INCINEROAR,
      ),
    ).toBe(true);
    expect(isSameSet(null, INCINEROAR)).toBe(false);
  });
});

describe("calcs carried with a set", () => {
  const calc = (id: string, text: string) => ({
    id,
    text,
    species: "incineroar",
    side: "offensive" as const,
  });
  it("brings each team's calcs for that Pokémon, each line once", () => {
    const line =
      "0 Atk Incineroar Flare Blitz vs. 0 HP / 0 Def Sneasler: 1-2 (73.2 - 86.6%) -- guaranteed 2HKO";
    const teams = [
      team("a", "One", [INCINEROAR], {
        calcs: [calc("1", line)],
        updatedAt: "2026-11-20T00:00:00Z",
      }),
      team("b", "Two", [{ ...INCINEROAR }], {
        calcs: [
          calc("2", line),
          calc("3", line.replace("Sneasler", "Kingambit")),
          { ...calc("4", "x"), species: "sneasler" },
        ],
        updatedAt: "2026-11-25T00:00:00Z",
      }),
    ];
    const [set] = setsFromOwnTeams(teams, "Incineroar");
    expect(set.teamIds).toEqual(["b", "a"]);
    expect(set.calcs.map((c) => c.id)).toEqual(["2", "3"]);
  });
});
