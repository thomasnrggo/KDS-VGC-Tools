import { describe, expect, it } from "vitest";
import { regulationIdFor, regulationsFor, type RegulationConfigEntry } from "./regulationConfig";

const entry = (id: string, status: RegulationConfigEntry["status"]): RegulationConfigEntry => ({
  id,
  label: id,
  status,
  speciesKeys: ["heatran", "dondozo"],
  items: ["Leftovers"],
  megaStones: { heatran: ["Heatranite"] },
  createdAt: "2026-11-30",
  updatedAt: "2026-11-30",
});

describe("regulationsFor", () => {
  it("keeps the regulations in code, the first current, when there's no config", () => {
    const list = regulationsFor(null);
    expect(list[0]).toMatchObject({ id: "regulation-m-c", status: "current" });
    expect(list.every((r, i) => i === 0 || r.status === "past")).toBe(true);
  });

  it("puts a draft last and never makes it current", () => {
    const list = regulationsFor({
      currentId: "regulation-m-d",
      regulations: { "regulation-m-d": entry("regulation-m-d", "draft") },
    });
    expect(list[0].id).toBe("regulation-m-c");
    expect(list.at(-1)).toMatchObject({ id: "regulation-m-d", status: "draft", custom: true });
  });

  it("makes an admin regulation current, first, with its Pokémon and Mega Stones", () => {
    const list = regulationsFor({
      currentId: "regulation-m-d",
      regulations: { "regulation-m-d": entry("regulation-m-d", "past") },
    });
    expect(list[0]).toMatchObject({ id: "regulation-m-d", status: "current" });
    expect(list[0].speciesKeys).toContain("heatran");
    expect(list[0].megaStoneItemsForSpecies("heatran")).toEqual(["Heatranite"]);
    expect(list.find((r) => r.id === "regulation-m-c")?.status).toBe("past");
  });

  it("makes an id from a label", () => {
    expect(regulationIdFor("Regulation M-D")).toBe("regulation-m-d");
  });
});
