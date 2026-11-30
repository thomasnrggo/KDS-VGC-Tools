import { REGULATIONS, type Regulation, type RegulationStatus } from "@/data/regulations";

/**
 * The admin's regulation settings (Admin → Regulations), on top of the
 * regulations in code (src/data/regulations/): new regulations made there —
 * a draft first, only staff see it — and which one is current. One public
 * doc, `appConfig/regulations` (everyone reads, admins write; see
 * firestore.rules), read by the root layout on the server and applied
 * before any page renders (see RegulationConfigProvider), so the ~40 places
 * that read REGULATIONS (REGULATIONS[0] as the current one) keep working.
 */
export interface RegulationConfigEntry {
  id: string;
  label: string;
  status: RegulationStatus;
  /** src/data/species.json keys legal under it. */
  speciesKeys: string[];
  /** Legal held items and Berries (not Mega Stones). */
  items: string[];
  /** Legal Mega Stones (display names) per species.json key. */
  megaStones: Record<string, string[]>;
  /** The regulation it was copied from, for reference. */
  basedOn?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegulationConfig {
  /** The current regulation (REGULATIONS[0]); unset: the first in code. */
  currentId?: string;
  /** Regulations made in Admin → Regulations, by id. */
  regulations?: Record<string, RegulationConfigEntry>;
}

/** The regulations in code, as they ship — what every config is applied to. */
const BUILT_IN: readonly Regulation[] = REGULATIONS.map((regulation, index) => ({
  ...regulation,
  status: index === 0 ? "current" : "past",
}));

function fromEntry(entry: RegulationConfigEntry): Regulation {
  const megaStones = entry.megaStones ?? {};
  return {
    id: entry.id,
    label: entry.label,
    status: entry.status,
    custom: true,
    speciesKeys: entry.speciesKeys ?? [],
    items: entry.items ?? [],
    megaStoneItemsForSpecies: (speciesKey) => megaStones[speciesKey] ?? [],
  };
}

/**
 * The full regulation list for a config: the ones in code plus the admin's,
 * the current one first (REGULATIONS[0] everywhere), then the others newest
 * first, drafts last. A draft is never current.
 */
export function regulationsFor(config: RegulationConfig | null | undefined): Regulation[] {
  const custom = Object.values(config?.regulations ?? {}).map(fromEntry);
  const all = [...custom.reverse(), ...BUILT_IN.map((regulation) => ({ ...regulation }))];
  const currentId =
    config?.currentId && all.some((r) => r.id === config.currentId && r.status !== "draft")
      ? config.currentId
      : BUILT_IN[0].id;
  for (const regulation of all) {
    if (regulation.id === currentId) regulation.status = "current";
    else if (regulation.status === "current") regulation.status = "past";
  }
  const rank = (regulation: Regulation) =>
    regulation.status === "current" ? 0 : regulation.status === "draft" ? 2 : 1;
  return all
    .map((regulation, order) => ({ regulation, order }))
    .sort((a, b) => rank(a.regulation) - rank(b.regulation) || a.order - b.order)
    .map(({ regulation }) => regulation);
}

let appliedKey: string | null = null;

/**
 * Puts a config's regulations into REGULATIONS, in place (its readers hold
 * the same array). Applying the same config again does nothing.
 */
export function applyRegulationConfig(config: RegulationConfig | null | undefined): void {
  const key = JSON.stringify(config ?? null);
  if (key === appliedKey) return;
  appliedKey = key;
  REGULATIONS.splice(0, REGULATIONS.length, ...regulationsFor(config));
}

/** The regulations someone can pick: drafts only for staff. */
export function pickableRegulations(isStaff: boolean): Regulation[] {
  return REGULATIONS.filter((regulation) => isStaff || regulation.status !== "draft");
}

/** A new regulation's id from its label ("Regulation M-D" → "regulation-m-d"). */
export function regulationIdFor(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
