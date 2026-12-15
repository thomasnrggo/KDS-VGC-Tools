import { normalizeSpeciesKey } from "@/lib/species/normalize";
import type { ParsedPokemon } from "@/types";

/**
 * When each regulation was in play — the app's registry (src/data/regulations)
 * doesn't carry dates. Newest first; `end` is exclusive. Give the next
 * regulation its own line as soon as it has a date: past the last `end`,
 * events wait for one rather than being filed under the wrong regulation.
 */
export const REGULATION_PERIODS: {
  id: string;
  start: string;
  end: string | null;
  /** Pokémon new in it, to tell its events from the one before's (regulationForTeams). */
  debuts?: string[];
}[] = [
  {
    id: "regulation-m-d",
    start: "2026-12-02",
    end: "2027-03-03",
    debuts: [
      "heatran",
      "dondozo",
      "tatsugiri",
      "latias",
      "latios",
      "flygon",
      "regirock",
      "regice",
      "registeel",
      "regieleki",
      "regidrago",
      "regigigas",
      "porygon-z",
      "cobalion",
      "terrakion",
      "virizion",
      "grafaiai",
    ],
  },
  { id: "regulation-m-c", start: "2026-09-09", end: "2026-12-02" },
  { id: "regulation-m-b", start: "2026-06-17", end: "2026-09-09" },
  { id: "regulation-m-a", start: "2026-04-08", end: "2026-06-17" },
];

/** The regulation an event on this (start) date was played under, or null. */
export function regulationForDate(date: string): string | null {
  return (
    REGULATION_PERIODS.find(
      (period) => period.start <= date && (period.end === null || date < period.end),
    )?.id ?? null
  );
}

/**
 * The regulation an event's title names: "M-D" or "M/D" anywhere, "MD" only
 * after "Reg" or "Regulation" (alone it could be anything). Null when it names
 * none we know, or more than one.
 */
export function regulationInTitle(title: string): string | null {
  const named = new Set<string>();
  const patterns = [
    /(?<![\p{L}\p{N}])M\s?[-/–]\s?([A-Z])(?![\p{L}\p{N}])/giu,
    /(?<![\p{L}\p{N}])Reg(?:ulation|ulaci[oó]n)?\.?(?:\s+Set)?\s*M([A-Z])(?![\p{L}\p{N}])/giu,
  ];
  for (const pattern of patterns)
    for (const [, letter] of title.matchAll(pattern)) {
      const id = `regulation-m-${letter.toLowerCase()}`;
      if (REGULATION_PERIODS.some((period) => period.id === id)) named.add(id);
    }
  return named.size === 1 ? [...named][0] : null;
}

/** The regulation an event counts for: the one its title names, else the one in play on its date. */
export function regulationForEvent(title: string, startDate: string): string | null {
  return regulationInTitle(title) ?? regulationForDate(startDate);
}

/** Fewer teams than this with a new Pokémon, and an event wasn't played under the new regulation. */
const MIN_DEBUT_TEAMS = 0.05;

/**
 * regulationForEvent, checked against the teams: an event can still be played
 * under the regulation before in the new one's first days (Las Vegas, December
 * 4-6, 2026, was M-C: none of its 984 teams had an M-D newcomer, against most
 * teams elsewhere). A title naming the regulation is taken at its word.
 */
export function regulationForTeams(
  title: string,
  startDate: string,
  teams: ParsedPokemon[][],
): string | null {
  const regulationId = regulationForEvent(title, startDate);
  if (regulationInTitle(title)) return regulationId;
  const index = REGULATION_PERIODS.findIndex((period) => period.id === regulationId);
  const debuts = REGULATION_PERIODS[index]?.debuts;
  const previous = REGULATION_PERIODS[index + 1];
  if (!debuts || !previous || teams.length === 0) return regulationId;
  const isDebut = ({ species }: ParsedPokemon) => {
    const key = normalizeSpeciesKey(species);
    return debuts.some((debut) => key === debut || key.startsWith(`${debut}-`));
  };
  const withDebut = teams.filter((team) => team.some(isDebut)).length;
  return withDebut < MIN_DEBUT_TEAMS * teams.length ? previous.id : regulationId;
}
