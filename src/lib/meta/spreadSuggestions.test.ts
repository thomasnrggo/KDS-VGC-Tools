import { describe, expect, it } from "vitest";
import {
  libraryTeamsWith,
  normalizedStatPoints,
  similarLibraryTeams,
  isMetaForm,
  spreadFamilies,
  spreadSuggestions,
} from "./spreadSuggestions";
import type { LibraryTeam } from "@/lib/teamLibrary/parseTeamLibrary";

describe("isMetaForm", () => {
  it("tells a Mega (by name or by its stone) from its base form", () => {
    expect(isMetaForm({ species: "Garchomp", item: "Garchompite Z" }, "Garchomp-Mega-Z")).toBe(
      true,
    );
    expect(isMetaForm({ species: "Garchomp-Mega-Z" }, "Garchomp-Mega-Z")).toBe(true);
    expect(isMetaForm({ species: "Garchomp", item: "Garchompite Z" }, "Garchomp")).toBe(false);
    expect(isMetaForm({ species: "Garchomp", item: "Choice Scarf" }, "Garchomp")).toBe(true);
  });
});

describe("libraryTeamsWith", () => {
  const team = (id: string, pokemon: string[], extra: Partial<LibraryTeam> = {}): LibraryTeam => ({
    id,
    description: "",
    creator: "",
    pokemon,
    items: [],
    pokepaste: `https://pokepast.es/${id}`,
    hasStatPoints: true,
    ...extra,
  });

  it("keeps the teams with it and Stat Points, the newest first", () => {
    const teams = [
      team("old", ["Garchomp"], { date: "2026-10-01", items: ["Life Orb"] }),
      team("new", ["Garchomp"], { date: "2026-11-01" }),
      team("mega", ["Garchomp"], { items: ["Garchompite Z"] }),
      team("noPoints", ["Garchomp"], { hasStatPoints: false }),
      team("noPaste", ["Garchomp"], { pokepaste: undefined }),
      team("other", ["Pelipper"]),
    ];
    expect(libraryTeamsWith(teams, "Garchomp").map((t) => t.id)).toEqual(["new", "old"]);
  });
});

describe("normalizedStatPoints", () => {
  it("writes Stat Points in stat order", () => {
    expect(normalizedStatPoints("32 Spe / 32 Atk / 2 HP")).toBe("2 HP / 32 Atk / 32 Spe");
  });

  it("leaves out no Stat Points and old-style EVs", () => {
    expect(normalizedStatPoints(undefined)).toBeNull();
    expect(normalizedStatPoints("0 HP")).toBeNull();
    expect(normalizedStatPoints("252 Atk / 252 Spe / 4 HP")).toBeNull();
  });
});

describe("similarLibraryTeams", () => {
  const six = ["Rillaboom", "Incineroar", "Garchomp", "Sneasler", "Kingambit", "Sinistcha"];
  const team = (id: string, pokemon: string[], extra: Partial<LibraryTeam> = {}): LibraryTeam => ({
    id,
    description: "",
    creator: "",
    pokemon,
    items: [],
    pokepaste: `https://pokepast.es/${id}`,
    hasStatPoints: true,
    ...extra,
  });

  it("keeps teams sharing five of six with a common team with it, the owner's pastes first", () => {
    const teams = [
      team("same", six, { pasteSource: "extracted", date: "2026-11-02" }),
      team("fiveOfSix", [...six.slice(0, 5), "Pelipper"], {
        pasteSource: "owner",
        date: "2026-10-01",
      }),
      team("fourOfSix", [...six.slice(0, 4), "Pelipper", "Archaludon"]),
      team("noRillaboom", six.slice(1).concat("Pelipper")),
    ];
    expect(similarLibraryTeams(teams, "Rillaboom", [six]).map((t) => t.id)).toEqual([
      "fiveOfSix",
      "same",
    ]);
  });

  it("ignores common teams without the Pokémon", () => {
    const other = ["Pelipper", "Archaludon", "Basculegion", "Sneasler", "Incineroar", "Garchomp"];
    expect(similarLibraryTeams([team("same", six)], "Rillaboom", [other])).toEqual([]);
  });
});

describe("spreadSuggestions", () => {
  const set = (nature: string, evs: string, extra: { item?: string; byOwner?: boolean } = {}) => ({
    pokemon: { species: "Garchomp", nature, evs, item: extra.item },
    byOwner: extra.byOwner ?? false,
  });

  it("groups the same nature and Stat Points, leaving out what can't be used", () => {
    const suggestions = spreadSuggestions([
      set("Jolly", "32 Atk / 32 Spe / 2 HP"),
      set("jolly", "2 HP / 32 Atk / 32 Spe"),
      set("Adamant", "32 Atk / 32 Spe / 2 HP"),
      set("Adamant", "252 Atk / 252 Spe"),
      { pokemon: { species: "Garchomp", evs: "32 Atk / 32 Spe" }, byOwner: true },
    ]);
    expect(suggestions).toEqual([
      { nature: "Jolly", evs: "2 HP / 32 Atk / 32 Spe", count: 2, byOwner: 0, withItem: 0 },
      { nature: "Adamant", evs: "2 HP / 32 Atk / 32 Spe", count: 1, byOwner: 0, withItem: 0 },
    ]);
  });

  it("ranks the owners' own pastes first, and an item's set's own spreads ahead of both", () => {
    const sets = [
      set("Jolly", "32 Atk / 32 Spe"),
      set("Jolly", "32 Atk / 32 Spe"),
      set("Adamant", "32 Atk / 32 Spe", { byOwner: true }),
      set("Modest", "32 SpA / 32 Spe", { item: "Choice Scarf" }),
    ];
    expect(spreadSuggestions(sets).map((s) => s.nature)).toEqual(["Adamant", "Jolly", "Modest"]);
    expect(spreadSuggestions(sets, "Choice Scarf").map((s) => s.nature)).toEqual([
      "Modest",
      "Adamant",
      "Jolly",
    ]);
  });
});

describe("spreadFamilies", () => {
  const suggestion = (nature: string, evs: string, count: number, byOwner = 0) => ({
    nature,
    evs,
    count,
    byOwner,
    withItem: 0,
  });

  it("groups alike spreads of a nature, totalled, the best-backed spread first", () => {
    const families = spreadFamilies([
      suggestion("Adamant", "17 HP / 32 Atk / 4 Def / 5 SpD / 8 Spe", 2, 2),
      suggestion("Adamant", "18 HP / 25 Atk / 5 Def / 10 SpD / 8 Spe", 2, 1),
      suggestion("Adamant", "32 HP / 15 Atk / 19 Spe", 2, 2),
      suggestion("Jolly", "17 HP / 32 Atk / 4 Def / 5 SpD / 8 Spe", 1),
    ]);
    expect(
      families.map((family) => [family.nature, family.label, family.count, family.byOwner]),
    ).toEqual([
      ["Adamant", "Max Atk · some HP · a bit of Def, SpD, Spe", 4, 3],
      ["Adamant", "Max HP · some Atk, Spe", 2, 2],
      ["Jolly", "Max Atk · some HP · a bit of Def, SpD, Spe", 1, 0],
    ]);
    expect(families[0].spreads[0].evs).toBe("17 HP / 32 Atk / 4 Def / 5 SpD / 8 Spe");
  });
});
