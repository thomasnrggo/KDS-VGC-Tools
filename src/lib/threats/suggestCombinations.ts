import { megaFormSpecies } from "@/lib/species/megaForm";
import type { ParsedPokemon, TeamCombination } from "@/types";
import { analyzeThreats, type AnswerLevel } from "./analyzeThreats";
import type { MetaThreatSet } from "./metaSets";
import { teamRoles, type RoleMember, type TeamRole } from "./teamChecks";

/** How much each kind of answer counts (a clean KO most). */
const ANSWER_VALUE: Record<AnswerLevel, number> = {
  ko: 1,
  rollKo: 0.8,
  check: 0.65,
  wall: 0.55,
  setup: 0.4,
};
/** Lead roles that win the first turn, and what each adds to a lead's score. */
const LEAD_ROLE_VALUE: Partial<Record<TeamRole, number>> = {
  fakeOut: 0.12,
  speedControl: 0.12,
  trickRoom: 0.12,
  intimidate: 0.08,
  redirection: 0.08,
  weather: 0.06,
  terrain: 0.04,
};
/** How much the lead pair's own answers count next to the four's. */
const LEAD_COVER_WEIGHT = 0.35;
/** How much being OHKO'd by common sets costs. */
const FRAGILITY_WEIGHT = 0.25;
/**
 * What each extra Mega Stone holder in the four costs: only one Mega
 * Evolves, so the other brings a Pokémon built around a form it won't take
 * (a Meganium without Mega Sol's sun) — rarely right.
 */
const EXTRA_MEGA_COST = 0.15;
/** How many suggestions to make. */
export const SUGGESTIONS = 3;

export interface SuggestedRole {
  role: TeamRole;
  index: number;
  via: string;
}

/** A lead pair and back pair (indexes into the team), and why. */
export interface SuggestedCombination {
  lead: [number, number];
  back: [number, number];
  /** The one to Mega Evolve (a Mega Stone holder among the four), or null. */
  mega: number | null;
  score: number;
  /** Meta sets one of the four answers / none does — most used first. */
  answered: MetaThreatSet[];
  unanswered: MetaThreatSet[];
  /** How many of the answered ones one of the four KOs (not just checks or walls). */
  kos: number;
  /** What the lead pair brings on turn one (Fake Out, Tailwind…). */
  leadRoles: SuggestedRole[];
}

function pairs(indexes: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let a = 0; a < indexes.length; a++) {
    for (let b = a + 1; b < indexes.length; b++) out.push([indexes[a], indexes[b]]);
  }
  return out;
}

function fours(count: number): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < count; a++)
    for (let b = a + 1; b < count; b++)
      for (let c = b + 1; c < count; c++)
        for (let d = c + 1; d < count; d++) out.push([a, b, c, d]);
  return out;
}

const sameSet = (a: number[], b: number[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/**
 * Lead/back combinations worth trying, from the team against the
 * metagame's most-used sets — rules, not AI: each four is scored by how
 * many of those sets one of them answers (weighted by usage and by how
 * cleanly: a KO over a check), the lead pair by its own answers and what
 * it does on turn one (Fake Out, speed control, Intimidate, redirection,
 * weather), less how many common sets OHKO the four. Each four is calced
 * on its own (the field it sets) once per Mega Stone holder Mega Evolving —
 * the other holders in their base form, so two Megas never both count. The
 * best few with different leads.
 */
export function suggestCombinations(
  team: ParsedPokemon[],
  sets: MetaThreatSet[],
  { count = SUGGESTIONS }: { count?: number } = {},
): SuggestedCombination[] {
  const members = team.map((mon, index) => ({ mon, index })).filter(({ mon }) => mon.species);
  if (members.length < 4 || sets.length === 0) return [];
  const isMegaHolder = (index: number) =>
    !!team[index]?.item && !!megaFormSpecies(team[index].species, team[index].item);
  // A stone holder that doesn't Mega Evolve fights in its base form (its own
  // ability, not the Mega's) — the stone does nothing else.
  const baseForm = (mon: ParsedPokemon): ParsedPokemon => ({ ...mon, item: undefined });

  const candidates: SuggestedCombination[] = [];
  for (const four of fours(team.length)) {
    if (four.some((index) => !team[index]?.species)) continue;
    const holders = four.filter(isMegaHolder);
    // Only one Mega per battle: each holder's turn, the others as they are without it.
    for (const mega of holders.length > 0 ? holders : [null]) {
      // The four on their own: their duels, and the field they set (not the six's).
      const members = four.map((index) =>
        isMegaHolder(index) && index !== mega ? baseForm(team[index]) : team[index],
      );
      const threats = analyzeThreats(members, sets);
      const totalUsage = threats.reduce((sum, threat) => sum + threat.set.usage, 0) || 1;
      const roles = teamRoles(members);
      /** A team index's place among the four. */
      const at = (index: number) => four.indexOf(index);
      const roleOf = (index: number): SuggestedRole[] =>
        (Object.entries(roles) as [TeamRole, RoleMember[]][]).flatMap(([role, list]) =>
          LEAD_ROLE_VALUE[role]
            ? list.filter((m) => m.index === at(index)).map((m) => ({ role, index, via: m.via }))
            : [],
        );
      const answerOf = (threatIndex: number, slots: number[]) =>
        Math.max(
          0,
          ...slots.map((slot) => {
            const level = threats[threatIndex].duels[at(slot)]?.answer;
            return level ? ANSWER_VALUE[level] : 0;
          }),
        );

      let cover = 0;
      let fragility = 0;
      const answered: MetaThreatSet[] = [];
      const unanswered: MetaThreatSet[] = [];
      let kos = 0;
      threats.forEach((threat, t) => {
        const weight = threat.set.usage / totalUsage;
        const best = answerOf(t, four);
        cover += weight * best;
        (best > 0 ? answered : unanswered).push(threat.set);
        if (best >= ANSWER_VALUE.rollKo) kos++;
        const ohkos = threat.duels.filter(
          (duel) => duel.ko === "ohko" || duel.ko === "rollOhko",
        ).length;
        fragility += weight * (ohkos / four.length);
      });
      for (const lead of pairs(four)) {
        const back = four.filter((index) => !lead.includes(index)) as [number, number];
        let leadCover = 0;
        threats.forEach((threat, t) => {
          leadCover += (threat.set.usage / totalUsage) * answerOf(t, lead);
        });
        const leadRoles = lead.flatMap(roleOf);
        // A role counts once per pair (two Fake Outs don't double it).
        const roleBonus = [...new Set(leadRoles.map((r) => r.role))].reduce(
          (sum, role) => sum + (LEAD_ROLE_VALUE[role] ?? 0),
          0,
        );
        candidates.push({
          lead,
          back,
          mega,
          score:
            cover +
            LEAD_COVER_WEIGHT * leadCover +
            roleBonus -
            FRAGILITY_WEIGHT * fragility -
            EXTRA_MEGA_COST * Math.max(0, holders.length - 1),
          answered: [...answered].sort((a, b) => b.usage - a.usage),
          unanswered: [...unanswered].sort((a, b) => b.usage - a.usage),
          leadRoles,
          kos,
        });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  // The best few, each with its own lead pair and its own four.
  const picked: SuggestedCombination[] = [];
  for (const candidate of candidates) {
    if (picked.length >= count) break;
    const four = [...candidate.lead, ...candidate.back];
    if (
      picked.some(
        (other) =>
          sameSet(other.lead, candidate.lead) || sameSet([...other.lead, ...other.back], four),
      )
    )
      continue;
    picked.push(candidate);
  }
  return picked;
}

/** Whether a saved combination already picks this lead and back (in any order). */
export function hasCombination(
  saved: TeamCombination[],
  suggestion: SuggestedCombination,
): boolean {
  return saved.some(
    (combination) =>
      sameSet(
        combination.leadPair.filter((slot): slot is number => slot !== null),
        suggestion.lead,
      ) &&
      sameSet(
        [...combination.backPair, combination.backAlt ?? null]
          .filter((slot): slot is number => slot !== null)
          .slice(0, 2),
        suggestion.back,
      ),
  );
}
