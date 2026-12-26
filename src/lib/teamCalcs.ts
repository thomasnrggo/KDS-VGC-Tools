import speciesData from "@/data/species.json";
import movesData from "@/data/moves.json";
import { NATURE_MODIFIERS, SPECIES_ALIASES } from "@/constants";
import { parseStatPoints } from "@/lib/stats/calculateFinalStats";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { generateId } from "@/lib/id";
import { speciesIdentity } from "@/lib/teamIdentity";
import { foldForSearch } from "@/lib/pokemonMatchesQuery";
import type { ParsedPokemon, TeamCalc, TeamCalcSide } from "@/types";

const SPECIES_KEYS = new Set(Object.keys(speciesData));
// Longest species names span three words ("Tapu Koko" is two, "Mr. Mime
// Galar" style names three).
const MAX_SPECIES_WORDS = 3;

/** A Pokémon named in a calc line. */
export interface CalcSpecies {
  /** A species.json key for its sprite — the Mega form when the line says "Mega …". */
  spriteKey: string;
  /** speciesIdentity — what it's matched against rosters by. */
  identity: string;
}

export interface ParsedCalcLine {
  attacker?: CalcSpecies;
  defender?: CalcSpecies;
  /** e.g. "113.6 - 134.9%". */
  percent?: string;
  /** e.g. "guaranteed OHKO", "93.75% chance to OHKO". */
  verdict?: string;
}

function lookupKey(words: string[]): string | null {
  const key = normalizeSpeciesKey(words.join(" "));
  const resolved = SPECIES_ALIASES[key] ?? key;
  return SPECIES_KEYS.has(resolved) ? resolved : null;
}

/**
 * The first Pokémon named in `text`, matching whole words against the
 * species data — longest match first, so "Lycanroc-Dusk" isn't read as
 * plain Lycanroc. A preceding "Mega" (and a following X/Y/Z) picks the Mega
 * form's sprite: "Mega Charizard Y" → charizard-mega-y.
 */
export function findCalcSpecies(text: string): CalcSpecies | null {
  const words = text.split(/\s+/).filter(Boolean);
  for (let start = 0; start < words.length; start++) {
    for (let length = Math.min(MAX_SPECIES_WORDS, words.length - start); length >= 1; length--) {
      const key = lookupKey(words.slice(start, start + length));
      if (!key) continue;
      let spriteKey = key;
      if (words[start - 1]?.toLowerCase() === "mega") {
        const letter = words[start + length]?.toLowerCase();
        const lettered = /^[xyz]$/.test(letter ?? "") ? `${key}-mega-${letter}` : null;
        if (lettered && SPECIES_KEYS.has(lettered)) spriteKey = lettered;
        else if (SPECIES_KEYS.has(`${key}-mega`)) spriteKey = `${key}-mega`;
      }
      return { spriteKey, identity: speciesIdentity(key) };
    }
  }
  return null;
}

/**
 * The speciesIdentity a section-header line names, or null when the line is
 * anything more than a species name — "Charizard", "Mega Charizard Y" — so a
 * comment that mentions a Pokémon ("watch Kingambit") stays a comment.
 */
function sectionHeaderSpecies(line: string): string | null {
  const words = line.split(/\s+/);
  if (words[0]?.toLowerCase() === "mega") words.shift();
  if (words.length > 1 && /^[xyz]$/i.test(words[words.length - 1])) words.pop();
  if (words.length === 0 || words.length > MAX_SPECIES_WORDS) return null;
  const key = lookupKey(words);
  return key ? speciesIdentity(key) : null;
}

/** True for a Showdown-calc line ("… vs. …: …"). */
export function isCalcLine(text: string): boolean {
  return text.includes(" vs. ");
}

/** Reads the attacker, defender, % range and KO verdict out of a Showdown-calc line; any part it can't find is left undefined. */
export function parseCalcLine(text: string): ParsedCalcLine {
  const vsIndex = text.indexOf(" vs. ");
  if (vsIndex === -1) return {};
  const afterVs = text.slice(vsIndex + " vs. ".length);
  const colonIndex = afterVs.indexOf(":");
  const defenderText = colonIndex === -1 ? afterVs : afterVs.slice(0, colonIndex);
  const result = colonIndex === -1 ? "" : afterVs.slice(colonIndex + 1);

  // Showdown writes "(113.6 - 134.9%)"; a "%" after the first number too is accepted (and dropped).
  const range = result.match(/\(([\d.]+)%?\s*-\s*([\d.]+)%\)/);
  const percent = range ? `${range[1]} - ${range[2]}%` : undefined;
  const verdictIndex = result.indexOf(" -- ");
  const verdict =
    verdictIndex === -1
      ? undefined
      : result.slice(verdictIndex + " -- ".length).trim() || undefined;

  return {
    attacker: findCalcSpecies(text.slice(0, vsIndex)) ?? undefined,
    defender: findCalcSpecies(defenderText) ?? undefined,
    percent,
    verdict,
  };
}

/** The other Pokémon in a calc — the one that isn't yours. */
export function calcThreat(calc: TeamCalc): CalcSpecies | undefined {
  const { attacker, defender } = parseCalcLine(calc.text);
  if (calc.side === "offensive") return defender;
  if (calc.side === "defensive") return attacker;
  if (attacker && attacker.identity !== calc.species) return attacker;
  return defender;
}

/** Calcs whose threat is on `roster` — the ones relevant to facing that team. */
export function calcsAgainst(calcs: TeamCalc[], roster: ParsedPokemon[]): TeamCalc[] {
  const identities = new Set(roster.map((mon) => speciesIdentity(mon.species)));
  return calcs.filter((calc) => {
    if (!isCalcLine(calc.text)) return false;
    const threat = calcThreat(calc);
    return !!threat && identities.has(threat.identity);
  });
}

/**
 * A calc line cut around its "(x - y%)" range and the KO chance after " -- ",
 * so they can be bold; the pieces join back into the exact line.
 */
export function calcLineParts(text: string) {
  const colonIndex = text.indexOf(":", text.indexOf(" vs. "));
  const range =
    colonIndex === -1 ? null : /\([\d.]+%?\s*-\s*[\d.]+%\)/.exec(text.slice(colonIndex));
  const percentStart = range ? colonIndex + range.index : -1;
  const percentEnd = range ? percentStart + range[0].length : -1;
  const dashIndex = text.indexOf(" -- ", Math.max(percentEnd, colonIndex));
  const verdictStart = colonIndex === -1 || dashIndex === -1 ? -1 : dashIndex + " -- ".length;
  const beforeEnd =
    percentStart !== -1 ? percentStart : verdictStart !== -1 ? verdictStart : text.length;
  return {
    before: text.slice(0, beforeEnd),
    percent: range ? range[0] : "",
    between:
      percentStart === -1
        ? ""
        : text.slice(percentEnd, verdictStart !== -1 ? verdictStart : text.length),
    verdict: verdictStart === -1 ? "" : text.slice(verdictStart),
  };
}

/** A calc's side — an unlabelled calc line counts as offensive when your Pokémon is the attacker. */
export function calcSide(calc: TeamCalc): TeamCalcSide {
  if (calc.side) return calc.side;
  return parseCalcLine(calc.text).attacker?.identity === calc.species ? "offensive" : "defensive";
}

export interface CalcsBetween {
  offensive: TeamCalc[];
  defensive: TeamCalc[];
}

/** The top of a calc's % range ("89.1 - 105.9%" → 105.9), or -1 without one. */
export function calcMaxPercent(calc: TeamCalc): number {
  const max = parseCalcLine(calc.text).percent?.match(/([\d.]+)%$/)?.[1];
  return max ? Number(max) : -1;
}

/** A Pokémon on one side of calcsBetween — `mega` picks its form; left out, either form counts. */
export interface CalcSideMon {
  species: string;
  mega?: boolean;
}

export const isMegaForm = (species: CalcSpecies) => /-mega/.test(species.spriteKey);

/** Your Pokémon as the calc line names it — the attacker of an offensive calc, the defender of a defensive one. */
export function calcOwnSpecies(calc: TeamCalc): CalcSpecies | undefined {
  const { attacker, defender } = parseCalcLine(calc.text);
  return calcSide(calc) === "offensive" ? attacker : defender;
}

/**
 * The calcs between two groups of Pokémon — `mine` (filed under them) and
 * `theirs` (the other Pokémon in the line) — split into offensive (you hit
 * them) and defensive (they hit you). A matchup plan's hover card passes one
 * Pokémon on one side and the other side's picks. A Pokémon with `mega` set
 * only matches calcs on that form ("Mega Garchomp Z" vs. plain "Garchomp").
 * Sorted by the groups' order (so one Pokémon against several reads per
 * opponent, in pick order), then highest damage first.
 */
export function calcsBetween(
  calcs: TeamCalc[],
  mine: CalcSideMon[],
  theirs: CalcSideMon[],
): CalcsBetween {
  const byIdentity = (mons: CalcSideMon[]) =>
    new Map(mons.map((mon) => [speciesIdentity(mon.species), mon.mega]));
  const myForms = byIdentity(mine);
  const theirForms = byIdentity(theirs);
  const matches = (forms: Map<string, boolean | undefined>, species: CalcSpecies | undefined) => {
    if (!species || !forms.has(species.identity)) return false;
    const mega = forms.get(species.identity);
    return mega === undefined || mega === isMegaForm(species);
  };
  const myOrder = [...myForms.keys()];
  const theirOrder = [...theirForms.keys()];
  const between = calcs
    .filter((calc) => {
      if (!calc.species || !myForms.has(calc.species) || !isCalcLine(calc.text)) return false;
      const myMon = calcOwnSpecies(calc);
      // A line that doesn't name your Pokémon (a bare note) can't say its form.
      const myFormOk = !myMon || myMon.identity !== calc.species || matches(myForms, myMon);
      return myFormOk && matches(theirForms, calcThreat(calc));
    })
    .map((calc) => {
      const own = calcOwnSpecies(calc);
      const threat = calcThreat(calc)!;
      return {
        calc,
        mine: myOrder.indexOf(calc.species!),
        // Base form before Mega, so each form's calcs stay together.
        myForm: own && isMegaForm(own) ? 1 : 0,
        theirs: theirOrder.indexOf(threat.identity),
        theirForm: isMegaForm(threat) ? 1 : 0,
        damage: calcMaxPercent(calc),
      };
    })
    .sort(
      (a, b) =>
        a.mine - b.mine ||
        a.myForm - b.myForm ||
        a.theirs - b.theirs ||
        a.theirForm - b.theirForm ||
        b.damage - a.damage,
    )
    .map(({ calc }) => calc);
  return {
    offensive: between.filter((calc) => calcSide(calc) === "offensive"),
    defensive: between.filter((calc) => calcSide(calc) === "defensive"),
  };
}

export interface CalcPasteResult {
  calcs: TeamCalc[];
  /** Lines that are calcs (as opposed to free-text entries). */
  calcCount: number;
}

/**
 * Turns a pasted calc document into entries, filed per Pokémon of yours —
 * see docs/team-report.md for the format. A species name alone on a line
 * starts a section, "Offensive"/"Defensive" sets the side, URLs are
 * ignored, and any other line is kept as a free-text entry. Calc lines
 * outside any section are filed by whichever side of the calc is on
 * `roster`.
 */
export function parseCalcPaste(raw: string, roster: ParsedPokemon[]): CalcPasteResult {
  const rosterIdentities = new Set(roster.map((mon) => speciesIdentity(mon.species)));
  let section: string | null = null;
  let side: TeamCalcSide | null = null;
  const calcs: TeamCalc[] = [];
  let calcCount = 0;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^https?:\/\//i.test(line)) continue;

    const sideHeader = line.toLowerCase();
    if (sideHeader === "offensive" || sideHeader === "defensive") {
      side = sideHeader;
      continue;
    }

    if (isCalcLine(line)) {
      calcCount += 1;
      const { attacker, defender } = parseCalcLine(line);
      let species = section;
      let lineSide = side;
      if (!species) {
        if (attacker && rosterIdentities.has(attacker.identity)) species = attacker.identity;
        else if (defender && rosterIdentities.has(defender.identity)) species = defender.identity;
      }
      if (!lineSide && species) {
        if (attacker?.identity === species) lineSide = "offensive";
        else if (defender?.identity === species) lineSide = "defensive";
      }
      calcs.push({ id: generateId(), text: line, species, side: lineSide });
      continue;
    }

    const header = sectionHeaderSpecies(line);
    if (header) {
      section = header;
      side = null;
      continue;
    }

    calcs.push({ id: generateId(), text: line, species: section, side });
  }

  return { calcs, calcCount };
}

/** Same text up to whitespace — how a re-saved calc is recognized. */
function calcTextKey(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** True when `species` already has this exact calc saved (any side), so saving it again would duplicate it. */
export function hasSavedCalc(calcs: TeamCalc[], species: string, text: string): boolean {
  const key = calcTextKey(text);
  return calcs.some((calc) => calc.species === species && calcTextKey(calc.text) === key);
}

/**
 * True when the calc's threat (the other Pokémon — see calcThreat) matches
 * any of the search `terms` (from parseSearchTerms), by its English name or,
 * via `translate`, its name in the Pokémon language.
 */
export function calcMatchesSearch(
  calc: TeamCalc,
  terms: string[],
  translate?: (species: string) => string,
): boolean {
  const threat = calcThreat(calc);
  if (!threat) return false;
  const names = [threat.identity, threat.spriteKey, translate?.(threat.identity) ?? ""].map(
    foldForSearch,
  );
  return terms.some((term) => names.some((name) => name && name.includes(term)));
}

/** Every move's name, lower-cased — to find a calc line's move. */
const MOVE_NAMES = new Map(
  Object.values(movesData as Record<string, { name: string }>).map((move) => [
    move.name.toLowerCase(),
    move.name,
  ]),
);
/** Longest move names span four words ("Ten Million Volt Thunderbolt" style). */
const MAX_MOVE_WORDS = 5;

/**
 * The move a Showdown-calc line uses — the longest known move name ending
 * the attacker's part ("… Mega Garchomp Z Helping Hand Earth Power vs. …" →
 * "Earth Power"; a note like "(spread)" after it is skipped), or null.
 */
export function calcMove(text: string): string | null {
  const vsIndex = text.indexOf(" vs. ");
  if (vsIndex === -1) return null;
  // "(spread)" and other notes after the move aren't part of it.
  const words = text
    .slice(0, vsIndex)
    .replace(/\([^)]*\)/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  for (let length = Math.min(MAX_MOVE_WORDS, words.length); length >= 1; length--) {
    const name = MOVE_NAMES.get(words.slice(-length).join(" ").toLowerCase());
    if (name) return name;
  }
  return null;
}

/** A calc line's damage range in % ("(82.7 - 97.8%)" → 82.7 and 97.8), or null without one. */
export function calcPercentRange(text: string): { min: number; max: number } | null {
  const range = text.match(/\(([\d.]+)%?\s*-\s*([\d.]+)%\)/);
  if (!range) return null;
  const [min, max] = [Number(range[1]), Number(range[2])];
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null;
}

/** What boosted a saved calc: Helping Hand, and each side's stat stage on the stats it used. */
export interface CalcModifiers {
  helpingHand: boolean;
  /** The attacker's stage on its attacking stat ("+2 Atk"), when not 0. */
  attackStage?: { stage: number; stat: string };
  /** The defender's stage on the defense the hit targets ("-1 Def"), when not 0. */
  defenseStage?: { stage: number; stat: string };
}

const STAGE_TOKEN = /^([+-]\d) \d+[+-]? (Atk|Def|SpA|SpD|Spe)\b/;

/**
 * Helping Hand and the stat stages a Showdown-calc line was worked out with
 * — "+2 32+ Atk Garchomp Helping Hand Earthquake vs. 0 HP / -1 0 Def
 * Incineroar: …" has Helping Hand, +2 Atk and -1 Def.
 */
export function calcModifiers(text: string): CalcModifiers {
  const vsIndex = text.indexOf(" vs. ");
  if (vsIndex === -1) return { helpingHand: false };
  const attackerPart = text.slice(0, vsIndex);
  const defenderPart = text.slice(vsIndex + " vs. ".length).replace(/^\d+ HP \/ /, "");
  const stage = (part: string) => {
    const match = STAGE_TOKEN.exec(part);
    return match ? { stage: Number(match[1]), stat: match[2] } : undefined;
  };
  return {
    helpingHand: / Helping Hand /.test(`${attackerPart} `),
    attackStage: stage(attackerPart),
    defenseStage: stage(defenderPart),
  };
}

/** The KO groups of the "By KO" view: one hit, two, three, four or more. */
export const KO_GROUPS = [1, 2, 3, 4] as const;
export type KoGroup = (typeof KO_GROUPS)[number];

/**
 * How many hits a calc takes to KO, for the "By KO" view: the line's own
 * verdict when it says ("93.75% chance to OHKO" → 1, "possible 3HKO" → 3 —
 * it counts items and recovery), else from its highest roll; 4 stands for
 * four or more. Null for a note or a line with no damage.
 */
export function calcKoGroup(text: string): KoGroup | null {
  if (!isCalcLine(text)) return null;
  const range = calcPercentRange(text);
  const verdict = text.slice(text.indexOf(" -- ") + 1 || text.length);
  const hits = /\bOHKO\b/i.test(verdict)
    ? 1
    : Number(verdict.match(/\b(\d+)HKO\b/i)?.[1] ?? NaN) ||
      (range && range.max > 0 ? Math.ceil(100 / range.max - 1e-9) : NaN);
  if (!Number.isFinite(hits) || hits < 1) return null;
  return Math.min(hits, 4) as KoGroup;
}

/** What changed in your set since a calc was saved (see calcOutdated). */
export type CalcChange = "statPoints" | "nature" | "move";

const STAT_KEYS = { HP: "hp", Atk: "atk", Def: "def", SpA: "spa", SpD: "spd" } as const;

/**
 * How a saved calc no longer matches `mon` — your Pokémon it's filed under,
 * as the set is now: the Stat Points or nature sign Showdown wrote for its
 * stats ("27+ SpA" when attacking; "30 HP / 20+ Def" when defending), or,
 * for an offensive calc, a move it no longer has. Empty when it still
 * matches, or the line doesn't say.
 */
export function calcOutdated(calc: TeamCalc, mon: ParsedPokemon): CalcChange[] {
  if (!isCalcLine(calc.text) || !calc.side) return [];
  const vsIndex = calc.text.indexOf(" vs. ");
  const own =
    calc.side === "offensive"
      ? calc.text.slice(0, vsIndex)
      : calc.text.slice(vsIndex + " vs. ".length).split(":")[0];
  const statPoints = parseStatPoints(mon.evs);
  const nature = NATURE_MODIFIERS[(mon.nature ?? "").toLowerCase()] ?? {};
  const changes = new Set<CalcChange>();
  // Showdown's spread tokens: "27+ SpA", "30 HP", "0- Def" — the leading ones of
  // your part, each maybe after a stat stage ("+1 27 SpA").
  const token = String.raw`(?:[+-]\d+\s+)?\d+[+-]?\s+(?:HP|Atk|Def|SpA|SpD)`;
  const tokens = own.match(new RegExp(String.raw`^\s*${token}(?:\s*\/\s*${token})*`));
  for (const part of tokens?.[0].split("/") ?? []) {
    const match = part.trim().match(/^(?:[+-]\d+\s+)?(\d+)([+-]?)\s+(HP|Atk|Def|SpA|SpD)$/);
    if (!match) continue;
    const stat = STAT_KEYS[match[3] as keyof typeof STAT_KEYS];
    if (Number(match[1]) !== statPoints[stat]) changes.add("statPoints");
    // Only a written sign says what the nature was: calcs saved before the
    // app's calculator wrote one have none, whatever the nature.
    if (stat !== "hp" && match[2]) {
      const sign = nature.increased === stat ? "+" : nature.decreased === stat ? "-" : "";
      if (match[2] !== sign) changes.add("nature");
    }
  }
  if (calc.side === "offensive") {
    const move = calcMove(calc.text);
    const known = (mon.moves ?? []).map((name) => name.toLowerCase());
    if (move && !known.includes(move.toLowerCase())) changes.add("move");
  }
  return [...changes];
}

/** The team's saved calcs whose Pokémon's set changed since (calcOutdated) — not those of one no longer on the team. */
export function outdatedCalcs(calcs: TeamCalc[], team: ParsedPokemon[]): TeamCalc[] {
  return calcs.filter((calc) => {
    const mon = team.find((teamMon) => speciesIdentity(teamMon.species) === calc.species);
    return !!mon && calcOutdated(calc, mon).length > 0;
  });
}
