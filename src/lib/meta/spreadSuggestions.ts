import { parseStatPoints } from "@/lib/stats/calculateFinalStats";
import { megaFormSpecies, stripMegaSuffix } from "@/lib/species/megaForm";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import type { LibraryTeam } from "@/lib/teamLibrary/parseTeamLibrary";
import type { ParsedPokemon, StatKey } from "@/types";

/**
 * Spread suggestions for /admin/meta-sets: event team sheets never list Stat
 * Points, but many Team Library pastes do — so the admin page reads a
 * Pokémon's recent pastes and offers their most common spreads (nature and
 * Stat Points) to use instead of typing one in.
 */

const STAT_ORDER: StatKey[] = ["hp", "atk", "def", "spa", "spd", "spe"];
const STAT_LABELS: Record<StatKey, string> = {
  hp: "HP",
  atk: "Atk",
  def: "Def",
  spa: "SpA",
  spd: "SpD",
  spe: "Spe",
};
/** The most Stat Points one stat can have — a paste above it is in old-style EVs, not Stat Points. */
const MAX_STAT_POINTS = 32;

/**
 * Whether a Pokémon is the metagame entry `species`, by form as the metagame
 * counts it: holding its own Mega Stone, it's the Mega ("Garchomp" @
 * Garchompite Z is "Garchomp-Mega-Z"), so a Mega's spreads and its base
 * form's stay apart.
 */
export function isMetaForm(mon: { species: string; item?: string }, species: string): boolean {
  const form = megaFormSpecies(mon.species, mon.item || undefined) ?? mon.species;
  return normalizeSpeciesKey(form) === normalizeSpeciesKey(species);
}

/** A team's Pokémon by base species (a Mega as its species), normalized — how the meta's common teams count them. */
function baseKeys(species: string[]): Set<string> {
  return new Set(species.map((name) => normalizeSpeciesKey(stripMegaSuffix(name))));
}

/** Pokémon a library team must share with a common team to count as one like it. */
export const MIN_SHARED_WITH_COMMON = 5;

/**
 * The library teams with this Pokémon whose paste has Stat Points AND that
 * are like one of the meta's common teams with it (sharing at least
 * MIN_SHARED_WITH_COMMON of its six) — the spreads of the teams that are
 * actually brought, not every paste that has the Pokémon. The owner's own
 * pastes first (VGCPastes' extracted ones are often read off a screenshot
 * or a rental), then the newest.
 */
export function similarLibraryTeams(
  teams: LibraryTeam[],
  species: string,
  commonTeams: string[][],
): LibraryTeam[] {
  const base = normalizeSpeciesKey(stripMegaSuffix(species));
  const common = commonTeams.map(baseKeys).filter((team) => team.has(base));
  return libraryTeamsWith(teams, species)
    .filter((team) => {
      const own = baseKeys(team.pokemon);
      return common.some(
        (candidate) =>
          [...candidate].filter((name) => own.has(name)).length >= MIN_SHARED_WITH_COMMON,
      );
    })
    .sort((a, b) => Number(b.pasteSource === "owner") - Number(a.pasteSource === "owner"));
}

/** The library's teams with this Pokémon (in this form) whose paste has Stat Points, the newest first. */
export function libraryTeamsWith(teams: LibraryTeam[], species: string): LibraryTeam[] {
  return teams
    .filter(
      (team) =>
        team.hasStatPoints &&
        !!team.pokepaste &&
        team.pokemon.some((name, index) =>
          isMetaForm({ species: name, item: team.items[index] }, species),
        ),
    )
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** A spread's Stat Points as a paste's EVs line, in stat order ("2 HP / 32 Atk / 32 Spe"); null when it has none or isn't in Stat Points. */
export function normalizedStatPoints(evs: string | undefined): string | null {
  const points = parseStatPoints(evs);
  const values = STAT_ORDER.map((stat) => points[stat]);
  if (values.every((value) => value === 0)) return null;
  if (values.some((value) => value > MAX_STAT_POINTS)) return null;
  return STAT_ORDER.filter((stat) => points[stat] > 0)
    .map((stat) => `${points[stat]} ${STAT_LABELS[stat]}`)
    .join(" / ");
}

export interface SpreadSuggestion {
  nature: string;
  /** Stat Points, as a paste's EVs line. */
  evs: string;
  /** Pastes running it. */
  count: number;
  /** Of them, the owner's own (not extracted by VGCPastes). */
  byOwner: number;
  /** Of them, with the item asked about. */
  withItem: number;
}

/** One Pokémon's set from a paste, and whether the paste is its owner's own. */
export interface PasteSet {
  pokemon: ParsedPokemon;
  byOwner: boolean;
}

/**
 * The spreads (nature + Stat Points) the sets run, ranked by the owners' own
 * pastes first, then by how many run it — and, for an item's set (`item`,
 * the one the admin is editing), the ones run with that item ahead of both.
 * Sets with no nature, no Stat Points or old-style EVs are left out.
 */
export function spreadSuggestions(sets: PasteSet[], item?: string): SpreadSuggestion[] {
  const byKey = new Map<string, SpreadSuggestion>();
  for (const { pokemon: set, byOwner } of sets) {
    const evs = normalizedStatPoints(set.evs);
    if (!evs || !set.nature) continue;
    const nature = set.nature.charAt(0).toUpperCase() + set.nature.slice(1).toLowerCase();
    const key = `${nature}|${evs}`;
    const entry = byKey.get(key) ?? { nature, evs, count: 0, byOwner: 0, withItem: 0 };
    entry.count += 1;
    if (byOwner) entry.byOwner += 1;
    if (item && set.item === item) entry.withItem += 1;
    byKey.set(key, entry);
  }
  return [...byKey.values()].sort(
    (a, b) =>
      (item ? b.withItem - a.withItem : 0) ||
      b.byOwner - a.byOwner ||
      b.count - a.count ||
      a.evs.localeCompare(b.evs),
  );
}

/** How much a stat has, in a spread family: max (25–32 Stat Points), some (13–24), a bit (3–12), or none. */
type Investment = "max" | "some" | "bit" | "none";

function investment(points: number): Investment {
  if (points >= 25) return "max";
  if (points >= 13) return "some";
  if (points >= 3) return "bit";
  return "none";
}

/** Spreads alike enough to read as one: the same nature, and each stat in the same Investment. */
export interface SpreadFamily {
  /** Nature and each stat's Investment. */
  key: string;
  nature: string;
  /** Its shape in words: "Max Atk · some HP · a bit of Def, SpD, Spe". */
  label: string;
  count: number;
  byOwner: number;
  withItem: number;
  /** Its exact spreads, ranked as spreadSuggestions ranks them — the first is the one to use. */
  spreads: SpreadSuggestion[];
}

function familyLabel(points: Record<StatKey, number>): string {
  const of = (level: Investment) =>
    STAT_ORDER.filter((stat) => investment(points[stat]) === level).map((s) => STAT_LABELS[s]);
  const max = of("max");
  const some = of("some");
  const bit = of("bit");
  return [
    max.length > 0 && `Max ${max.join(", ")}`,
    some.length > 0 && `some ${some.join(", ")}`,
    bit.length > 0 && `a bit of ${bit.join(", ")}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The suggestions grouped into families of alike spreads (same nature, each
 * stat in the same band — see Investment), so a Pokémon built many slightly
 * different ways still shows what most run: "Adamant · Max Atk · some HP" over
 * a dozen spreads each in one or two pastes. Ranked like spreadSuggestions,
 * on the family's totals; `suggestions` must already be ranked.
 */
export function spreadFamilies(suggestions: SpreadSuggestion[], item?: string): SpreadFamily[] {
  const byKey = new Map<string, SpreadFamily>();
  for (const suggestion of suggestions) {
    const points = parseStatPoints(suggestion.evs);
    const key = `${suggestion.nature}|${STAT_ORDER.map((stat) => investment(points[stat])).join(",")}`;
    const family = byKey.get(key) ?? {
      key,
      nature: suggestion.nature,
      label: familyLabel(points),
      count: 0,
      byOwner: 0,
      withItem: 0,
      spreads: [],
    };
    family.count += suggestion.count;
    family.byOwner += suggestion.byOwner;
    family.withItem += suggestion.withItem;
    family.spreads.push(suggestion);
    byKey.set(key, family);
  }
  return [...byKey.values()].sort(
    (a, b) =>
      (item ? b.withItem - a.withItem : 0) ||
      b.byOwner - a.byOwner ||
      b.count - a.count ||
      a.label.localeCompare(b.label),
  );
}
