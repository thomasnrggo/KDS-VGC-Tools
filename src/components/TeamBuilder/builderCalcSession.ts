import type { DamageCalcOptions } from "@/types";
import type { StatOverrides } from "@/lib/stats/applyStatOverrides";
import type { PokemonBattleState, SidebarEntry } from "../DamageCalculator/RosterPokemonPicker";
import type { SideConditions } from "../DamageCalculator/calcShared";

/** One opponent in the builder calculator's roster: its set, and its own Mega toggle, boosts and stat overrides. */
export interface OpponentSlot {
  entry: SidebarEntry;
  mega: boolean;
  state: PokemonBattleState;
  overrides: StatOverrides;
}

/**
 * The Team Builder calculator's work for one team — its opponents and the
 * field — kept for the browser tab's session, so closing the panel,
 * switching its view or leaving the page and coming back resumes it.
 */
export interface BuilderCalcSession {
  opponents: OpponentSlot[];
  opponentIndex: number;
  doubles: boolean;
  weather: DamageCalcOptions["weather"];
  terrain: DamageCalcOptions["terrain"];
  fairyAura: boolean;
  gravity: boolean;
  yourSide: SideConditions;
  theirSide: SideConditions;
}

const key = (teamId: string) => `builderCalc:${teamId}`;

function isSession(value: unknown): value is BuilderCalcSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<BuilderCalcSession>;
  return (
    Array.isArray(session.opponents) &&
    session.opponents.length > 0 &&
    session.opponents.every(
      (slot) =>
        typeof slot?.entry?.pokemon?.species === "string" &&
        typeof slot.mega === "boolean" &&
        typeof slot.state === "object" &&
        typeof slot.overrides === "object",
    ) &&
    typeof session.opponentIndex === "number" &&
    typeof session.doubles === "boolean" &&
    typeof session.fairyAura === "boolean" &&
    typeof session.gravity === "boolean" &&
    typeof session.yourSide === "object" &&
    typeof session.theirSide === "object"
  );
}

export function readBuilderCalcSession(teamId: string): BuilderCalcSession | null {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(key(teamId)) ?? "null");
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeBuilderCalcSession(teamId: string, session: BuilderCalcSession): void {
  try {
    window.sessionStorage.setItem(key(teamId), JSON.stringify(session));
  } catch {
    // Storage unavailable (private browsing etc.) — the work just isn't remembered.
  }
}
