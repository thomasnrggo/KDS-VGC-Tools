/**
 * Prints the response plan for one matchup (docs/response-plan.md), to judge
 * it before it has a card.
 *
 *   npm run response-plan -- <yours.txt> <theirs.txt> ["Froslass, Heatran / Rillaboom, Sneasler"]
 *
 * Both files are Showdown pastes. The third argument is your usual plan:
 * lead / back, by species. Its first Mega Stone holder Mega Evolves.
 */
import { readFileSync } from "node:fs";
import { parseTeam } from "@/lib/parseTeam";
import { megaDisplayName } from "@/lib/species/megaForm";
import { normalizeSpeciesKey } from "@/lib/species/normalize";
import { actionLabel, type Actions, type Lead, type LeadSlots } from "@/lib/response/compareLeads";
import type { PlayedTurn } from "@/lib/response/playTurn";
import type { Reason } from "@/lib/response/reasons";
import { responsePlan, type PlanResult, type UsualPlan } from "@/lib/response/responsePlan";
import type { ParsedPokemon } from "@/types";

const [yoursFile, theirsFile, usualText] = process.argv.slice(2);
if (!yoursFile || !theirsFile) {
  console.error('Usage: npm run response-plan -- yours.txt theirs.txt ["Lead, Lead / Back, Back"]');
  process.exit(1);
}
const yours = parseTeam(readFileSync(yoursFile, "utf8"));
const theirs = parseTeam(readFileSync(theirsFile, "utf8"));

function readUsual(text: string): UsualPlan {
  const find = (name: string) => {
    const index = yours.findIndex((mon) =>
      normalizeSpeciesKey(mon.species).startsWith(normalizeSpeciesKey(name.trim())),
    );
    if (index < 0) throw new Error(`No ${name.trim()} on your team`);
    return index;
  };
  const [lead, back] = text.split("/").map((pair) => pair.split(",").map(find) as LeadSlots);
  return { lead, back };
}

const named = (team: ParsedPokemon[], index: number, mega: number | null) =>
  (index === mega && megaDisplayName(team[index].species, team[index].item)) || team[index].species;
const pair = (team: ParsedPokemon[], slots: LeadSlots, mega: number | null) =>
  slots.map((index) => named(team, index, mega)).join(" + ");

function planLine({ lead, back, score }: PlanResult) {
  return `lead ${pair(yours, lead.slots, lead.mega)}, back ${pair(yours, back.slots, back.mega)}  (score ${score.toFixed(2)}: lead ${lead.score.toFixed(2)}, answers ${Math.round(back.cover * 100)}% of their team)`;
}

function reasonLine(reason: Reason): string {
  const their = (index: number) => named(theirs, index, index);
  const mine = (index: number) => yours[index].species;
  switch (reason.kind) {
    case "fieldReplaced":
      return `${their(reason.theirs)}'s ${reason.to} replaces ${mine(reason.yours)}'s ${reason.from}.`;
    case "leadKod":
      return `${their(reason.theirs)}'s ${reason.move} does ${reason.min}-${reason.max}% to ${mine(reason.yours)}${reason.first ? `, and moves first (Speed ${reason.speeds.theirs} vs ${reason.speeds.yours})` : ""}.`;
    case "speedControl":
      return `${their(reason.theirs)}'s ${reason.control === "tailwind" ? "Tailwind" : "Trick Room"} goes up in ${reason.leads} of the ${reason.of} leads that have it.`;
    case "unanswered":
      return `None of the four answers ${their(reason.theirs)}.`;
  }
}

function actionsLine(
  side: "yours" | "theirs",
  turn: PlayedTurn,
  team: ParsedPokemon[],
  lead: Lead,
  actions: Actions,
  foes: ParsedPokemon[],
  foe: Lead,
) {
  return actions
    .map((action, slot) => {
      const mon = team[lead.slots[slot]];
      const aim = "target" in action ? ` → ${foes[foe.slots[action.target]].species}` : "";
      const accuracy = turn.events
        .flatMap((event) =>
          event.kind === "hit" && event.side === side && event.index === slot ? event.targets : [],
        )
        .reduce((least, hit) => Math.min(least, hit.accuracy), 1);
      const chance = accuracy < 1 ? ` (hits ${Math.round(accuracy * 100)}%)` : "";
      return `${mon.species} ${actionLabel(mon, action)}${aim}${chance}`;
    })
    .join(", ");
}

const began = performance.now();
const plan = responsePlan(yours, theirs, { usual: usualText ? readUsual(usualText) : undefined });
const took = performance.now() - began;
if (!plan) {
  console.log("Not enough Pokémon with moves to plan with.");
  process.exit(0);
}
if (plan.usual) console.log(`Your plan:  ${planLine(plan.usual)}`);
if (plan.keepUsual) console.log("It's already the best, or close to it.");
console.log(`${plan.keepUsual ? "Best found" : "Suggested"}: ${planLine(plan.best)}`);
if (plan.reasons.length > 0) {
  console.log("\nWhat your plan struggles with:");
  for (const reason of plan.reasons) console.log(`- ${reasonLine(reason)}`);
}
const show = ({ theirs: foe, score, yours: mine, reply, turn }: (typeof plan.turns)[number]) => {
  const left = (side: "yours" | "theirs") =>
    turn.hpLeft[side].map((hp) => `${Math.round(hp)}%`).join(" / ");
  console.log(`\n  vs ${pair(theirs, foe.slots, foe.mega)}  (${score.toFixed(2)})`);
  console.log(`    You:  ${actionsLine("yours", turn, yours, plan.best.lead, mine, theirs, foe)}`);
  console.log(
    `    Worst reply: ${actionsLine("theirs", turn, theirs, foe, reply, yours, plan.best.lead)}`,
  );
  console.log(`    Left if all hit: yours ${left("yours")}, theirs ${left("theirs")}`);
};
console.log("\nTurn one against the leads that hurt your plan most:");
plan.turns.forEach(show);
if (!plan.turns.includes(plan.watchOut)) {
  console.log("\nWatch out for:");
  show(plan.watchOut);
}
if (plan.estimated) console.log("\nTheir Stat Points are estimated.");
console.log(`\n(${took.toFixed(0)} ms)`);
