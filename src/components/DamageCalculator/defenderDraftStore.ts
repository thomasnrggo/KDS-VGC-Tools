import type { ParsedPokemon } from "@/types";
import type { StatOverrides } from "@/lib/stats/applyStatOverrides";
import type { SidebarEntry } from "./RosterPokemonPicker";

/** A side's work in progress — its roster, which entry is open, its Mega toggle and Stat Point/nature edits — kept so leaving the page and coming back resumes it. */
export interface DefenderDraft {
  sidebar: SidebarEntry[];
  selectedIndex: number | null;
  mega: boolean;
  statOverrides: StatOverrides;
}

/**
 * The left side's draft: also the team it was loaded from and that team's
 * Pokémon as they were then — so the draft is kept only while that team is
 * still the active one, and entries left as loaded pick up later edits to it.
 */
export interface AttackerDraft extends DefenderDraft {
  teamId: string | null;
  base: ParsedPokemon[];
}

function isDraft(value: unknown): value is DefenderDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<DefenderDraft>;
  return (
    Array.isArray(draft.sidebar) &&
    draft.sidebar.every((entry) => typeof entry?.pokemon?.species === "string") &&
    (draft.selectedIndex === null || typeof draft.selectedIndex === "number") &&
    typeof draft.mega === "boolean" &&
    typeof draft.statOverrides === "object"
  );
}

function isAttackerDraft(value: unknown): value is AttackerDraft {
  if (!isDraft(value)) return false;
  const draft = value as Partial<AttackerDraft>;
  return (draft.teamId === null || typeof draft.teamId === "string") && Array.isArray(draft.base);
}

/** A draft kept in localStorage under `key`, read once per page load. */
function draftStore<T>(key: string, isValid: (value: unknown) => value is T) {
  /** `undefined` = not read yet, `null` = nothing (usable) saved. */
  let cached: T | null | undefined;
  return {
    read(): T | null {
      if (cached === undefined) {
        try {
          const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
          cached = isValid(parsed) ? parsed : null;
        } catch {
          cached = null;
        }
      }
      return cached;
    },
    write(draft: T): void {
      cached = draft;
      try {
        window.localStorage.setItem(key, JSON.stringify(draft));
      } catch {
        // Storage unavailable (private browsing etc.) — the draft just isn't remembered.
      }
    },
  };
}

const defenderStore = draftStore("damageCalcDefender", isDraft);
const attackerStore = draftStore("damageCalcAttacker", isAttackerDraft);

export const readDefenderDraft = defenderStore.read;
export const writeDefenderDraft = defenderStore.write;
export const readAttackerDraft = attackerStore.read;
export const writeAttackerDraft = attackerStore.write;

/**
 * The draft's roster with the entries still as they were loaded from the
 * team (equal to one of `base`) swapped for that Pokémon as the team has it
 * now — edits made since in the Team Builder show; edits made here stay.
 */
export function refreshFromTeam(
  sidebar: SidebarEntry[],
  base: ParsedPokemon[],
  team: ParsedPokemon[],
): SidebarEntry[] {
  const loaded = base.map((mon) => JSON.stringify(mon));
  return sidebar.map((entry) => {
    const at = loaded.indexOf(JSON.stringify(entry.pokemon));
    return at !== -1 && team[at] ? { ...entry, pokemon: team[at] } : entry;
  });
}
