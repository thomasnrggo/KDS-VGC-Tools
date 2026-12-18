import { teamMatchup, type AnswerLevel } from "@/lib/threats";
import type { ParsedPokemon } from "@/types";
import { isMegaHolder, type Lead, type LeadResult, type LeadSlots } from "./compareLeads";

/** How well a four handles their six, beyond turn one. */
export interface Back {
  slots: LeadSlots;
  /** The one of the four that Mega Evolves: the lead's, else one in the back, else null. */
  mega: number | null;
  /** 0–1: how much of their team the four answers, what hurts your lead most counting more. */
  cover: number;
  /** The cover, less what a second Mega Stone costs: to compare backs with. */
  score: number;
  /** Their Pokémon (indexes) none of the four answers, worst for your lead first. */
  unanswered: number[];
}

const ANSWER_VALUE: Record<AnswerLevel, number> = {
  ko: 1,
  rollKo: 0.8,
  check: 0.65,
  wall: 0.55,
  setup: 0.4,
};

/** How much more one of theirs counts for each point your lead does worse against it than usual. */
const TROUBLE_WEIGHT = 2;
const LEAST_WEIGHT = 0.25;
/** What each Mega Stone holder that can't evolve costs the back, as in suggestCombinations. */
const EXTRA_MEGA_COST = 0.15;

/** How much each of theirs matters to the back: more when your lead does badly against leads with it. */
function weightsOf(lead: LeadResult, theirs: ParsedPokemon[]): number[] {
  return theirs.map((_, index) => {
    const scores = lead.matchups
      .filter((matchup) => matchup.theirs.slots.includes(index))
      .map((matchup) => matchup.score);
    if (scores.length === 0) return LEAST_WEIGHT;
    const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return Math.max(LEAST_WEIGHT, 1 + TROUBLE_WEIGHT * (lead.average - mean));
  });
}

/** The one of these that Mega Evolves, for each choice the lead leaves open. */
function megasOf(team: ParsedPokemon[], lead: Lead, back: LeadSlots): (number | null)[] {
  if (lead.mega !== null) return [lead.mega];
  const holders = back.filter((index) => isMegaHolder(team[index]));
  return holders.length > 0 ? holders : [null];
}

/**
 * How one back does behind a lead: each of theirs against the four's best
 * answer to it (the duels of teamMatchup), one Mega among the four.
 */
export function scoreBack(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  lead: LeadResult,
  slots: LeadSlots,
): Back | null {
  const weights = weightsOf(lead, opponent);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const stones = [...lead.slots, ...slots].filter((index) => isMegaHolder(team[index])).length;
  const cost = EXTRA_MEGA_COST * Math.max(0, stones - 1);
  let best: Back | null = null;
  for (const mega of megasOf(team, lead, slots)) {
    const four = [...lead.slots, ...slots].map((index) =>
      isMegaHolder(team[index]) && index !== mega
        ? { ...team[index], item: undefined }
        : team[index],
    );
    const matchup = teamMatchup(four, opponent);
    if (!matchup) return null;
    const answers = matchup.their.map(({ result }) =>
      Math.max(0, ...result.duels.map(({ answer }) => (answer ? ANSWER_VALUE[answer] : 0))),
    );
    const cover = answers.reduce((sum, answer, at) => sum + answer * weights[at], 0) / total;
    if (best && cover <= best.cover) continue;
    const unanswered = answers
      .flatMap((answer, index) => (answer === 0 ? [index] : []))
      .sort((a, b) => weights[b] - weights[a]);
    best = { slots, mega, cover, score: cover - cost, unanswered };
  }
  return best;
}

/** The back that best covers what troubles a lead; null when there aren't two left to bring. */
export function chooseBack(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  lead: LeadResult,
): Back | null {
  const rest = team.flatMap((mon, index) =>
    mon.species && mon.moves?.length && !lead.slots.includes(index) ? [index] : [],
  );
  let best: Back | null = null;
  rest.forEach((a, at) => {
    for (const b of rest.slice(at + 1)) {
      const back = scoreBack(team, opponent, lead, [a, b]);
      if (back && (!best || back.score > best.score)) best = back;
    }
  });
  return best;
}
