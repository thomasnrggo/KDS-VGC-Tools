import { withSpread } from "@/lib/threats";
import type { ParsedPokemon } from "@/types";
import { chooseBack, scoreBack, type Back } from "./chooseBack";
import {
  compareLeads,
  isMegaHolder,
  type LeadMatchup,
  type LeadResult,
  type LeadSlots,
} from "./compareLeads";
import type { DamageCache } from "./playTurn";
import { reasonsFor, topReasons, type Reason } from "./reasons";

/**
 * A plan B for one opponent, worked out by code (docs/response-plan.md): your
 * best lead and back against their six, and why your usual plan struggles.
 */

/** A lead and back you already use (indexes into your team). */
export interface UsualPlan {
  lead: LeadSlots;
  back: LeadSlots;
  /** Which of the four Mega Evolves; omitted, the first that can. */
  mega?: number | null;
}

export interface PlanResult {
  lead: LeadResult;
  back: Back;
  /** The lead's score plus what the four covers, to compare plans with. */
  score: number;
}

export interface ResponsePlan {
  /** Your usual plan, scored the same way; null when none was given. */
  usual: PlanResult | null;
  /** The best plan found. */
  best: PlanResult;
  /** Your usual plan is already the best, or close enough that switching isn't worth it. */
  keepUsual: boolean;
  /** What troubles your usual plan, those `best` avoids first. */
  reasons: Reason[];
  /** `best`'s turn one against the leads your usual plan does worst against. */
  turns: LeadMatchup[];
  /** The lead that does best against `best`. */
  watchOut: LeadMatchup;
  /** Their spreads are estimated (an open team sheet has no Stat Points). */
  estimated: boolean;
}

/** How much answering their whole six counts next to the lead's score. */
const COVER_WEIGHT = 0.5;
/** A plan has to beat yours by this much to be worth switching to. */
const WORTH_SWITCHING = 0.05;
const TURNS_SHOWN = 3;

const scored = (lead: LeadResult, back: Back | null): PlanResult | null =>
  back && { lead, back, score: lead.score + COVER_WEIGHT * back.score };

const same = (a: LeadSlots, b: LeadSlots) => a.includes(b[0]) && a.includes(b[1]);

/** Your usual plan among the leads compared, with its own back. */
function scoreUsual(
  team: ParsedPokemon[],
  opponent: ParsedPokemon[],
  leads: LeadResult[],
  { lead, back, mega }: UsualPlan,
): PlanResult | null {
  const chosen =
    mega !== undefined
      ? mega
      : ([...lead, ...back].find((index) => isMegaHolder(team[index])) ?? null);
  const inLead = chosen !== null && lead.includes(chosen) ? chosen : null;
  const candidates = leads.filter((result) => same(result.slots, lead));
  const result = candidates.find((candidate) => candidate.mega === inLead) ?? candidates[0];
  return result ? scored(result, scoreBack(team, opponent, result, back)) : null;
}

/** The plan for one opponent; null when either team can't field one (under four of yours, two of theirs). */
export function responsePlan(
  team: ParsedPokemon[],
  opponentTeam: ParsedPokemon[],
  { usual: usualPlan, expected }: { usual?: UsualPlan; expected?: LeadSlots } = {},
): ResponsePlan | null {
  const spreads = opponentTeam.map(withSpread);
  const opponent = spreads.map(({ pokemon }) => pokemon);
  const canPlay = (mon: ParsedPokemon) => !!mon.species && !!mon.moves?.length;
  if (team.filter(canPlay).length < 4 || opponent.filter(canPlay).length < 2) return null;

  const cache: DamageCache = new Map();
  const leads = compareLeads(team, opponent, { expected, cache });
  const plans = leads
    .flatMap((lead) => scored(lead, chooseBack(team, opponent, lead)) ?? [])
    .sort((a, b) => b.score - a.score);
  const best = plans[0];
  if (!best) return null;
  const usual = usualPlan ? scoreUsual(team, opponent, leads, usualPlan) : null;

  const reasonsOf = (plan: PlanResult) => reasonsFor(team, opponent, plan.lead, plan.back, cache);
  const hardest = (usual ?? best).lead.matchups.slice(0, TURNS_SHOWN);
  return {
    usual,
    best,
    keepUsual: !!usual && best.score - usual.score < WORTH_SWITCHING,
    reasons: usual ? topReasons(reasonsOf(usual), reasonsOf(best)) : [],
    turns: hardest.flatMap(
      ({ theirs }) =>
        best.lead.matchups.find((matchup) => same(matchup.theirs.slots, theirs.slots)) ?? [],
    ),
    watchOut: best.lead.matchups[0],
    estimated: spreads.some(({ estimated }) => estimated),
  };
}
