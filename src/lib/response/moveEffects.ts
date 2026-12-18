import movesData from "@/data/moves.json";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import type { MoveData, StatStages } from "@/types/damage";

/**
 * What a move does besides its damage, as far as the turn engine (playTurn)
 * needs it. Read from each move's Showdown description where that says it
 * plainly, so a newly added move is covered without a list to keep.
 */

const MOVES = movesData as unknown as Record<string, MoveData>;

export interface MoveEffects {
  key: string;
  data: MoveData;
  /** Its user's stat changes after it hits (Close Combat, Draco Meteor, Flame Charge). */
  selfStages?: StatStages;
  /** Its target's, when they always happen (Icy Wind, Electroweb, Snarl). */
  targetStages?: StatStages;
  /** Hits its user's partner too (Earthquake, Discharge). */
  hitsPartner: boolean;
  /** Spends the first turn charging, unless `chargesNotIn` is up (or Power Herb). */
  charges: boolean;
  chargesNotIn?: "Sun" | "Rain";
  /** Only works on a target about to attack (Sucker Punch). */
  needsAttackingTarget: boolean;
  /** Only works in a terrain (Steel Roller). */
  needsTerrain: boolean;
  /** Ends the terrain once it hits (Steel Roller, Ice Spinner). */
  endsTerrain: boolean;
  /** Hits through Protect (Feint). */
  ignoresProtect: boolean;
  /** Its power depends on its user's HP (Dragon Energy). */
  usesOwnHp: boolean;
  /** The share of its user's HP it costs (Steel Beam ½, Explosion all of it). */
  hpCost: number;
}

const STAT_NAMES: Record<string, keyof StatStages> = {
  attack: "atk",
  atk: "atk",
  defense: "def",
  def: "def",
  "sp. atk": "spa",
  spatk: "spa",
  "sp. def": "spd",
  spdef: "spd",
  speed: "spe",
  spe: "spe",
};

/** "Defense and Sp. Def", "Atk/Def/Spe" → those stats at `stage`; undefined when it names none (accuracy). */
function parseStages(names: string, stage: number): StatStages | undefined {
  const stats = names
    .toLowerCase()
    .split(/, | and |\//)
    .flatMap((name) => STAT_NAMES[name.trim()] ?? []);
  return stats.length > 0 ? Object.fromEntries(stats.map((stat) => [stat, stage])) : undefined;
}

const SELF_STAGES = /^(lowers|raises|100% chance to raise) the user's (.+?) by (\d)/i;
const TARGET_STAGES =
  /^100% chance (?:to )?lower (?:the )?(?:target's|foe\(s\)|adjacent pkmn) (.+?) by (\d)/i;
/** These hit the partner too, though their description doesn't say so. */
const ALSO_HITS_PARTNER = new Set(["misty-explosion", "sparkling-aria"]);

function read(key: string, data: MoveData): MoveEffects {
  const text = data.shortDesc ?? "";
  const self = text.match(SELF_STAGES);
  const target = text.match(TARGET_STAGES);
  const damages = data.category !== "Status";
  return {
    key,
    data,
    selfStages:
      damages && self
        ? parseStages(self[2], Number(self[3]) * (/^lowers/i.test(self[1]) ? -1 : 1))
        : undefined,
    targetStages: damages && target ? parseStages(target[1], -Number(target[2])) : undefined,
    hitsPartner:
      !!data.isSpread && (/adjacent (pokemon|pkmn)/i.test(text) || ALSO_HITS_PARTNER.has(key)),
    charges: damages && /turn 2|first turn, then/i.test(text),
    chargesNotIn: key.startsWith("solar-") ? "Sun" : key === "electro-shot" ? "Rain" : undefined,
    needsAttackingTarget: /fails if target is not attacking/i.test(text),
    needsTerrain: /fails if there is no terrain/i.test(text),
    endsTerrain: /ends the terrain|ends the effects of terrain/i.test(text),
    ignoresProtect: /nullifies detect|bypasses protection|breaks/i.test(text),
    usesOwnHp: /(less|more) power.*\buser/i.test(text),
    hpCost: /user faints/i.test(text) ? 1 : /user loses 50% max HP\./i.test(text) ? 0.5 : 0,
  };
}

const cache = new Map<string, MoveEffects | null>();

/** A move's effects, by name; null for one we don't know. */
export function moveEffects(move: string): MoveEffects | null {
  const known = cache.get(move);
  if (known !== undefined) return known;
  const key = normalizeSpeciesKey(move);
  const effects = MOVES[key] ? read(key, MOVES[key]) : null;
  cache.set(move, effects);
  return effects;
}
