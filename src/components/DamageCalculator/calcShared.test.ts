import { describe, expect, it, vi } from "vitest";

// The module's components reach Firebase (saving calcs), which needs a config
// to load; the label itself never calls it.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY ??= "test";
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??= "test";
  process.env.NEXT_PUBLIC_FIREBASE_APP_ID ??= "test";
});
import { calculateDamage } from "@/lib/damage/calculateDamage";
import { formatCalculationLabel } from "./calcShared";
import { DEFAULT_BATTLE_STATE } from "./RosterPokemonPicker";

describe("formatCalculationLabel", () => {
  const attacker = { species: "Basculegion", ability: "Adaptability", evs: "32 Atk" };
  const defender = { species: "Froslass" };
  const label = (faintedAllies: number) => {
    const options = { isDoublesFormat: true, attackerFaintedAllies: faintedAllies };
    const result = calculateDamage(attacker, defender, "Last Respects", options)!;
    return formatCalculationLabel(
      attacker,
      defender,
      "Last Respects",
      result,
      DEFAULT_BATTLE_STATE,
      DEFAULT_BATTLE_STATE,
      options,
    );
  };

  it("names Last Respects' power once an ally has fainted", () => {
    expect(label(2)).toContain("Last Respects (150 BP) vs.");
    expect(label(0)).toContain("Last Respects vs.");
  });
});
