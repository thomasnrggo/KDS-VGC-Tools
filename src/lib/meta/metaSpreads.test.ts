import { describe, expect, it } from "vitest";
import {
  findMetaSpread,
  metaNatureSpreadKey,
  metaSpreadKey,
  withMetaSpread,
  type MetaSpreads,
} from "./metaSpreads";

const spread = (nature: string, evs: string) => ({ nature, evs, updatedAt: "2026-11-29" });

const SPREADS: MetaSpreads = {
  Rillaboom: spread("Adamant", "32 HP / 32 Atk / 2 Spe"),
  [metaNatureSpreadKey("Rillaboom", "Brave")]: spread("Brave", "32 HP / 32 Atk / 2 Def"),
  [metaSpreadKey("Rillaboom", "Choice Band")]: spread("Jolly", "32 Atk / 32 Spe / 2 HP"),
};

describe("findMetaSpread", () => {
  it("takes the item's own spread first, then its nature's, then the Pokémon's", () => {
    expect(findMetaSpread(SPREADS, "Rillaboom", "Choice Band", "Brave")?.nature).toBe("Jolly");
    expect(findMetaSpread(SPREADS, "Rillaboom", "Miracle Seed", "Brave")?.nature).toBe("Brave");
    expect(findMetaSpread(SPREADS, "Rillaboom", "Miracle Seed", "Adamant")?.nature).toBe("Adamant");
    expect(findMetaSpread(SPREADS, "Rillaboom", "Miracle Seed")?.evs).toBe(
      "32 HP / 32 Atk / 2 Spe",
    );
    expect(findMetaSpread(SPREADS, "Incineroar", "Sitrus Berry", "Careful")).toBeUndefined();
  });
});

describe("withMetaSpread", () => {
  it("gives a set the spread for the nature its team sheets show", () => {
    const { pokemon, fromAdmin } = withMetaSpread(
      { species: "Rillaboom", item: "Miracle Seed", nature: "Brave", moves: [] },
      "Rillaboom",
      SPREADS,
    );
    expect(fromAdmin).toBe(true);
    expect(pokemon).toMatchObject({ nature: "Brave", evs: "32 HP / 32 Atk / 2 Def" });
  });
});
