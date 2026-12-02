import { describe, expect, it } from "vitest";
import { megaFormSpecies } from "./megaForm";
import { resolveEffectiveAbility } from "./resolveEffectiveAbility";
import { resolveSpeciesImage } from "./resolveSpeciesImage";
import { calculateFinalStats } from "@/lib/stats/calculateFinalStats";

/** Regulation M-D's new forms, as Showdown pastes write them. */
describe("Regulation M-D forms", () => {
  it.each(["Tatsugiri", "Tatsugiri-Droopy", "Tatsugiri-Stretchy"])(
    "%s Mega Evolves with Tatsugirinite into a Premium Grade Mega",
    (species) => {
      const mega = megaFormSpecies(species, "Tatsugirinite");
      expect(mega).not.toBeNull();
      expect(resolveEffectiveAbility(species, "Tatsugirinite", "Commander")).toBe("Premium Grade");
      expect(resolveSpeciesImage(mega!)?.imageUrl).toMatch(/0978-.*Mega\.png$/);
      expect(calculateFinalStats({ species, item: "Tatsugirinite" })!.spa).toBeGreaterThan(
        calculateFinalStats({ species })!.spa,
      );
    },
  );

  it.each([
    ["Heatran", "Heatranite", "Water Compaction"],
    ["Latios", "Latiosite", "Levitate"],
    ["Latias", "Latiasite", "Levitate"],
  ])("%s Mega Evolves with %s", (species, stone, ability) => {
    expect(megaFormSpecies(species, stone)).toBe(`${species}-Mega`);
    expect(resolveEffectiveAbility(species, stone, undefined)).toBe(ability);
  });

  it("Greninja-Bond is Battle Bond Greninja: Greninja's stats and sprite, no Ash form", () => {
    const bond = calculateFinalStats({ species: "Greninja-Bond" });
    expect(bond).toEqual(calculateFinalStats({ species: "Greninja" }));
    expect(resolveSpeciesImage("Greninja-Bond")?.imageUrl).toMatch(/0658-Battle-Bond\.png$/);
  });
});
