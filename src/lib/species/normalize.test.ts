import { describe, expect, it } from "vitest";
import abilities from "@/data/abilities.json";
import abilityDescriptions from "@/data/abilityDescriptions.json";
import moves from "@/data/moves.json";
import { isSameName, normalizeSpeciesKey } from "./normalize";

describe("apostrophes in names", () => {
  it("don't matter, straight or curly", () => {
    expect(normalizeSpeciesKey("Dragon’s Maw")).toBe("dragons-maw");
    expect(isSameName("Mind’s Eye", "Mind's Eye")).toBe(true);
    expect(isSameName("Dragon's Maw", "Transistor")).toBe(false);
  });

  it("are straight in our data, like Showdown's", () => {
    const names = [
      ...Object.values(abilities).flatMap((list) => list.map((ability) => ability.name)),
      ...Object.values(abilityDescriptions).map((ability) => ability.name),
      ...Object.values(moves).map((move) => move.name),
    ];
    expect(names.filter((name) => name.includes("’"))).toEqual([]);
    expect(abilities.regidrago.map((ability) => ability.name)).toEqual(["Dragon's Maw"]);
  });
});
