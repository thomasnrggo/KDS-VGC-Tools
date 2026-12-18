import { describe, expect, it } from "vitest";
import { parseTeam } from "@/lib/parseTeam";
import { leadsOf, playLeads, scoreLead, startLeads, type Lead } from "./compareLeads";
import { actionMove, playTurn } from "./playTurn";
import { reasonsFor } from "./reasons";
import { responsePlan } from "./responsePlan";

// The matchup the plan was designed on (docs/response-plan.md): the owner's
// Regulation M-D team against the r/VGC Kickoff Cup champion's.
const YOURS = parseTeam(`Raichu @ Raichunite Y
Ability: Lightning Rod
EVs: 32 HP / 11 Def / 23 Spe
Timid Nature
- Zap Cannon
- Focus Blast
- Fake Out
- Protect

Froslass @ Froslassite
Ability: Snow Cloak
EVs: 26 HP / 17 SpA / 23 Spe
Timid Nature
- Protect
- Blizzard
- Shadow Ball
- Aurora Veil

Heatran @ Shuca Berry
Ability: Flash Fire
EVs: 24 HP / 20 SpA / 22 Spe
Modest Nature
- Heat Wave
- Flash Cannon
- Earth Power
- Protect

Primarina @ Leftovers
Ability: Liquid Voice
EVs: 32 HP / 22 Def / 8 SpD / 4 Spe
Timid Nature
- Hyper Voice
- Moonblast
- Haze
- Protect

Sneasler @ Grassy Seed
Ability: Unburden
EVs: 8 HP / 32 Atk / 5 SpD / 21 Spe
Jolly Nature
- Dire Claw
- Close Combat
- Swords Dance
- Protect

Rillaboom @ Assault Vest
Ability: Grassy Surge
EVs: 30 HP / 20 Atk / 1 SpD / 15 Spe
Adamant Nature
- Fake Out
- Grassy Glide
- Wood Hammer
- High Horsepower`);

const THEIRS = parseTeam(`Regidrago @ Life Orb
Ability: Dragon's Maw
EVs: 1 Def / 32 SpA / 1 SpD / 32 Spe
Timid Nature
- Dragon Energy
- Draco Meteor
- Earth Power
- Protect

Whimsicott @ Focus Sash
Ability: Prankster
EVs: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Moonblast
- Encore
- Protect
- Tailwind

Gholdengo @ Choice Specs
Ability: Good as Gold
EVs: 27 HP / 9 Def / 7 SpA / 11 SpD / 12 Spe
Modest Nature
- Make It Rain
- Shadow Ball
- Power Gem
- Trick

Sneasler @ White Herb
Ability: Unburden
EVs: 16 HP / 20 Atk / 30 Spe
Adamant Nature
- Close Combat
- Gunk Shot
- Rock Tomb
- Protect

Rillaboom @ Assault Vest
Ability: Grassy Surge
EVs: 32 HP / 15 Atk / 6 SpD / 13 Spe
Adamant Nature
- Grassy Glide
- Wood Hammer
- High Horsepower
- Fake Out

Charizard @ Charizardite Y
Ability: Blaze
EVs: 28 HP / 14 Def / 3 SpA / 21 Spe
Modest Nature
- Protect
- Weather Ball
- Heat Wave
- Solar Beam`);

const [RAICHU, FROSLASS, HEATRAN, , SNEASLER, RILLABOOM] = [0, 1, 2, 3, 4, 5];
const [REGIDRAGO, WHIMSICOTT, , , , CHARIZARD] = [0, 1, 2, 3, 4, 5];
const USUAL = { lead: [FROSLASS, HEATRAN], back: [RILLABOOM, SNEASLER] } satisfies {
  lead: [number, number];
  back: [number, number];
};

describe("leadsOf", () => {
  it("lists each pair once per Mega it can bring", () => {
    const has = (leads: Lead[], slots: number[]) =>
      leads.filter((lead) => lead.slots.join() === slots.join()).map((lead) => lead.mega);
    const yours = leadsOf(YOURS, { saveMega: true });
    expect(has(yours, [RAICHU, FROSLASS])).toEqual([RAICHU, FROSLASS]);
    // Raichu as it is, keeping the Mega for Froslass in the back.
    expect(has(yours, [RAICHU, HEATRAN])).toEqual([RAICHU, null]);
    expect(has(yours, [HEATRAN, RILLABOOM])).toEqual([null]);
    expect(leadsOf(THEIRS, { saveMega: false })).toHaveLength(15);
  });
});

describe("playLeads", () => {
  const rillaboomHeatran: Lead = { slots: [HEATRAN, RILLABOOM], mega: null };

  it("opens with Fake Out against Whimsicott and Regidrago, and comes out ahead", () => {
    const theirs: Lead = { slots: [REGIDRAGO, WHIMSICOTT], mega: null };
    const matchup = playLeads(YOURS, THEIRS, rillaboomHeatran, theirs);
    expect(matchup.yours[1].kind).toBe("fakeOut");
    expect(matchup.score).toBeGreaterThan(0);
    // Which of the two it hits is a judgment call; it says whether Tailwind goes up.
    expect(matchup.speedControl).toMatchObject([{ kind: "tailwind", by: WHIMSICOTT }]);
  });

  it("Fake Out on Whimsicott and Heatran's hit KO it before Tailwind, losing nobody", () => {
    const start = startLeads(YOURS, THEIRS, rillaboomHeatran, {
      slots: [REGIDRAGO, WHIMSICOTT],
      mega: null,
    });
    const { hpLeft, field } = playTurn(start, {
      yours: [
        { kind: "attack", move: "Heat Wave", target: 0 },
        { kind: "fakeOut", target: 1 },
      ],
      theirs: [{ kind: "attack", move: "Draco Meteor", target: 1 }, { kind: "tailwind" }],
    });
    expect(field.tailwind.theirs).toBe(false);
    expect(hpLeft.theirs[1]).toBe(0);
    expect(Math.min(...hpLeft.yours)).toBeGreaterThan(0);
  });

  it("only plays moves each Pokémon has", () => {
    const { matchups } = scoreLead(YOURS, THEIRS, rillaboomHeatran);
    expect(matchups).toHaveLength(15);
    for (const { theirs, yours, reply } of matchups) {
      yours.forEach((action, slot) =>
        expect(actionMove(YOURS[rillaboomHeatran.slots[slot]], action)).not.toBeNull(),
      );
      reply.forEach((action, slot) =>
        expect(actionMove(THEIRS[theirs.slots[slot]], action)).not.toBeNull(),
      );
    }
  });

  it("counts an expected lead as much as all the others", () => {
    const plain = scoreLead(YOURS, THEIRS, rillaboomHeatran);
    const best = plain.matchups.at(-1)!;
    const expected = scoreLead(YOURS, THEIRS, rillaboomHeatran, { expected: best.theirs.slots });
    expect(expected.score).toBeCloseTo((plain.score + best.score) / 2);
  });
});

describe("responsePlan", () => {
  const plan = responsePlan(YOURS, THEIRS, { usual: USUAL })!;

  it("suggests four different Pokémon with at most one Mega, better than the usual plan", () => {
    const four = [...plan.best.lead.slots, ...plan.best.back.slots];
    expect(new Set(four).size).toBe(4);
    if (plan.best.back.mega !== null) expect(four).toContain(plan.best.back.mega);
    expect(plan.usual).not.toBeNull();
    expect(plan.best.score).toBeGreaterThan(plan.usual!.score);
    expect(plan.keepUsual).toBe(false);
    expect(plan.turns).toHaveLength(3);
    expect(plan.estimated).toBe(false);
  });

  it("says their sun replaces your snow", () => {
    expect(plan.reasons).toContainEqual({
      kind: "fieldReplaced",
      yours: FROSLASS,
      theirs: CHARIZARD,
      from: "Snow",
      to: "Sun",
    });
    const all = reasonsFor(YOURS, THEIRS, plan.usual!.lead, plan.usual!.back);
    expect(all.map(({ reason }) => reason)).toContainEqual(
      expect.objectContaining({
        kind: "leadKod",
        yours: HEATRAN,
        move: "Close Combat",
        first: true,
      }),
    );
  });

  it("keeps the usual plan when it's the best one", () => {
    const { best } = plan;
    const again = responsePlan(YOURS, THEIRS, {
      usual: { lead: best.lead.slots, back: best.back.slots, mega: best.back.mega },
    })!;
    expect(again.keepUsual).toBe(true);
    expect(again.usual!.score).toBeCloseTo(best.score);
  });

  it("needs four of yours and two of theirs", () => {
    expect(responsePlan(YOURS.slice(0, 3), THEIRS)).toBeNull();
    expect(responsePlan(YOURS, THEIRS.slice(0, 1))).toBeNull();
  });

  it("estimates the spreads of an open team sheet", () => {
    const sheet = THEIRS.slice(0, 3).map((mon) => ({ ...mon, evs: undefined }));
    expect(responsePlan(YOURS, sheet)!.estimated).toBe(true);
  });
});
