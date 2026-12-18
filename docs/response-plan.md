# Response plan (a plan B, worked out by code)

Status: **planned** 2026-12-15. Phase 1 (the Fake Out fix) shipped in 0.3.55;
phases 2 and 3 (the turn engine, the plan itself) are built, not yet released. Next: phase 4, judging
it on real matchups.

When an opponent is hard for your usual plan, the app says why, and suggests a lead and back that
handle it better. Everything is computed in the browser: no AI, no cost per use. AI is a possible
later step (see "AI, later").

## Why code first

On 2026-12-15 the same prompt (the owner's Regulation M-D team against the r/VGC Kickoff Cup
champion, with every number taken from our engine) went to three AI models, one run each:

| Model           | Numbers                | Plan B's opening               | Main mistakes                                                         |
| --------------- | ---------------------- | ------------------------------ | --------------------------------------------------------------------- |
| Claude Opus 5.5 | right                  | works, loses Raichu            | has Raichu act after a likely KO                                      |
| ChatGPT         | right, but misread sun | loses its Mega                 | two moves for one Pokémon in one turn                                 |
| Claude Haiku    | right                  | works, loses nothing that turn | switches and attacks in one turn; misses that their sun replaces Snow |

- The useful part (why plan A fails, which lead works, turn one) comes from facts we can compute.
- The mistakes were about game rules, which code can enforce.
- All three were weakest after turn one, so we only plan turn one in detail.

It's one matchup and one run each: enough to choose a direction, not to rank the models.

## What the first version does

On a matchup page (`/teams/[teamId]/matchups/[opponentId]`), a **Suggested response** card:

1. **Why plan A struggles**: up to 3 reasons, each with a number.
2. **Plan B**: lead 2 + back 2, which one Mega Evolves, and why.
3. **Turn one** against their 3 most dangerous leads: your two actions and what's left after.
4. **Watch out for**: the lead that beats plan B.
5. **Add as plan**: saves it as the matchup's next plan, reasons in its notes (`addPlan`,
   `withPlans` in `src/lib/matchupPlans.ts`).

If plan A is already the best or close to it, the card says so and suggests nothing.

Not in this version: turns after the first, predicting what the opponent will do, changes to your
sets, and a typed strategy.

**Plan A** is the matchup's own Plan A when its four are picked, else the team's first full
combination. With neither, the card skips "why plan A struggles" and only suggests a plan.

## What we have

| Piece                                                | Where                                     | Used for                               |
| ---------------------------------------------------- | ----------------------------------------- | -------------------------------------- |
| Damage, with weather, terrain, items and abilities   | `src/lib/damage/calculateDamage.ts`       | every number                           |
| One turn of a 2v2                                    | `simulateTurn`, `damage/doublesTurn.ts`   | the starting point for the turn engine |
| All six against all six                              | `teamMatchup`, `threats/`                 | how hard the matchup is, and the back  |
| Fours and leads against the meta's sets              | `suggestCombinations`, `threats/`         | a comparison to beat                   |
| Estimated Stat Points                                | `withSpread`, `threats/estimateSpread.ts` | opponents from open team sheets        |
| Several plans per matchup, with the opponent's picks | `src/lib/matchupPlans.ts`                 | saving, and the expected lead          |

### What `simulateTurn` is missing

Checked in the code (Focus Sash also by running it):

- **Focus Sash is ignored**: a Pokémon at full HP faints to one big hit.
- Every Pokémon attacks: no Protect, Tailwind, Trick Room or Aurora Veil as its action.
- Both of a side's Pokémon aim at the same target.
- Only Fake Out is blocked by Armor Tail and Psychic Terrain, not other priority moves.
- Weather and terrain are given from outside, so nobody's Mega Evolution changes them.
- Accuracy is ignored.
- It recalculates damage on every call: about 0.3 ms a turn in Node, too slow for tens of thousands
  of turns.

## How it works

New folder `src/lib/response/`, pure and unit-tested.

### 1. The turn engine (`playTurn.ts`)

Takes two Pokémon a side, one **action** each and the starting field. Returns HP left, who fainted,
the field after, and the events in order.

```ts
type Action =
  | { kind: "attack"; move: string; target: 0 | 1 } // a spread move hits both
  | { kind: "fakeOut"; target: 0 | 1 }
  | { kind: "protect" }
  | { kind: "tailwind" }
  | { kind: "trickRoom" }
  | { kind: "auroraVeil" };
```

One action per Pokémon and at most one Mega per side, so an illegal turn can't be written.

Rules it must get right:

- **Field on entry:** abilities on switch-in, then Mega Evolution, each from fastest to slowest. The
  last one set stays, so the slower one's weather wins.
- **Order:** priority, then Speed, reversed in Trick Room. Prankster adds 1 to status moves.
  Tailwind changes Speed for the rest of the turn.
- **Fake Out:** no effect on Ghost types (unless the user has Scrappy), or on a target protected by
  Armor Tail, Psychic Terrain, Inner Focus or the like.
- **Focus Sash:** one hit from full HP leaves 1 HP. Multi-hit moves break it.
- **Aurora Veil:** only in Snow when it's used; two thirds damage in doubles.
- **Seeds and Unburden:** a Terrain Seed is used once its terrain is up.

Damage is calculated once per attacker, move, target and field, then looked up.

As built, it's two steps: `startTurn` brings the four in (the field, Megas), and `playTurn` plays a set
of actions from there, so comparing many actions doesn't repeat the first. Every move is taken to hit,
and each hit carries its accuracy and its chance to KO for the scoring to weigh. Speed ties go to the
opponent. It also counts Sitrus and resist Berries, White Herb, Life Orb and recoil, a partner's Fairy
Aura, Earthquake on your own partner, and stat changes that always happen (Close Combat, Icy Wind).

Not modelled, to keep in mind when scoring: redirection (Follow Me, Lightning Rod), Commander (Dondozo
with Tatsugiri), Wide Guard, Reflect and Light Screen, Weakness Policy, Trace, status moves such as
Encore or Taunt, and moves without a fixed power (Super Fang, Counter, Beat Up), which count as no
damage.

Measured in Node: 90,000 turns of the sample matchup in 1.6 s (about 0.02 ms each, against 0.3 ms for
`simulateTurn`). A phone is slower, so phase 3 still has to keep the actions few.

`simulateTurn` stays as it is for the 2v2 mode, with its Fake Out bug fixed. Moving the 2v2 mode to
the new engine is a later cleanup.

### 2. Comparing leads (`compareLeads.ts`)

A team has 15 pairs, a few more with two Mega Stones, so a matchup is about 250 pairs of leads.

1. For each Pokémon, keep its sensible actions: its best hit and best priority hit on each target, its
   best spread move, Fake Out, Protect, and its field moves.
2. Keep each side's 6 best turns, judged against a few plain turns of the other side (both hit one
   foe, or support and a hit). A Tailwind or Trick Room turn is always kept.
3. Play your 6 against their 6. **Score a turn** from the HP left (a Pokémon still standing counts for
   at least half), who KOs whom next turn (with the new Speeds and the HP left), and a bonus for a
   Tailwind or Aurora Veil that's up. A move under 85% accuracy has its miss played out too.
4. **Your best turn** is the one with the best mix of average and worst result across their replies,
   since you don't know what they'll do.
5. **A lead's score** is half its average across their leads, half the average of its 3 worst. If
   the plan already has their expected picks (`theirs`), that lead counts as much as the rest together.

Damage counts at the middle roll. A KO that needs a high roll counts for part, and a move that can
miss counts by its accuracy.

Nothing tells us which leads opponents really use (team sheets don't say), so every lead counts the
same unless the user picks one. The card must not call a lead "likely".

### 3. Choosing the back (`chooseBack.ts`)

From the other four, the pair that best answers their six, using `teamMatchup`'s duels: what your lead
does badly against counts more. Only one Mega counts among the four, and a second Mega Stone costs the
same 0.15 as in `suggestCombinations`. A plan's score is its lead's plus half of this.

### 4. Reasons (`reasons.ts`)

Each check returns data, not text, so it can be translated. The first set:

| Reason                                            | Example                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------- |
| Their weather or terrain replaces yours           | Mega Charizard Y is slower than Mega Froslass (141 vs 179): sun stays |
| One of your leads is KO'd before it moves         | Regidrago (145) moves before Heatran (119)                            |
| One of your leads is KO'd in one hit              | Make It Rain does 130–154% to Mega Froslass                           |
| Their speed control goes up and you can't stop it | Prankster Tailwind moves first                                        |
| Something has no answer among your four           | nothing in the four KOs or walls Gholdengo                            |

Text goes in `src/lib/i18n/messages` (en/es), as sentences with the numbers filled in.

## Phases

Each one is a normal patch release.

1. ~~**Fix Fake Out** in `simulateTurn` against targets it can't affect.~~ Done (`priorityBlocked`).
2. ~~**The turn engine** with tests for every rule above. Nothing visible.~~ Done
   (`src/lib/response/playTurn.ts`).
3. ~~**Compare leads, choose the back, reasons.**~~ Done (`responsePlan.ts`). To print a plan for two
   pastes: `npm run response-plan -- yours.txt theirs.txt "Lead, Lead / Back, Back"` (your usual plan,
   optional).
4. **Check it on 5–10 real matchups** with the owner (below). Adjust the weights. **Stop here if it
   isn't better than `suggestCombinations`.**
5. **The card** on the matchup page, behind a new `responsePlan` flag, off by default; staff see it.
6. **Turn the flag on** once it has been used for real prep.

Later, with the same engine: your own game plan on the Strategy tab (compare leads against many
meta teams instead of one), and "which teams beat you" by Pokémon.

## How we know it works

**The first test case** is the matchup above (owner's team against
[this paste](https://pokepast.es/254b43589257261c)). The engine should find that:

- If both Megas evolve on the same turn, sun stays, so Aurora Veil would fail (Charizard's Heat Wave
  KOs Froslass before it gets there).
- With Rillaboom + Heatran against Whimsicott + Regidrago, Fake Out on Whimsicott and Heatran's
  attack on it stop Tailwind and KO it, with both of yours standing.
- Heatran is KO'd by Sneasler's Close Combat before it moves.
- Fake Out does nothing to Gholdengo.

**For the 5–10 matchups**, the owner picks teams they've played. For each, compare the response plan,
`suggestCombinations` against the same opponent, and what the owner would bring. It passes if:

- no turn it shows is illegal;
- its plan B is one the owner would consider in at least 7 of 10;
- it beats `suggestCombinations` more often than it loses to it.

**First results** (2026-12-15, the owner's team against the 80 public M-D teams). Not proof it's good:
only the engine's own score says these plans are better.

- Against the sample matchup it suggests Mega Raichu Y + Rillaboom, back Heatran + Primarina.
- The usual plan was already the best, or close to it, in 13 of the 80.
- About 1.2 s a matchup in Node, so a phone will be slower: the card needs a Web Worker.

**To settle with the owner:** against Whimsicott + Regidrago, Rillaboom + Heatran's best turn is Fake
Out on Regidrago (it takes no damage, but Tailwind goes up), not on Whimsicott (which stops Tailwind,
but is wasted if Whimsicott Protects). Which would a player pick?

**Speed:** under 1 second on a phone for one matchup. If it takes longer, move it to a Web Worker or
drop more actions first.

## Limits to say in the card

- It looks at one turn. A lead that loses turn one but wins later is scored too low.
- It doesn't know how people play: no predictions, no bluffs.
- Opponents without Stat Points use estimated spreads, so close KOs and Speeds may be wrong.

## AI, later

Only if phase 4 shows the plan is right but the template text isn't clear enough:

- An **Explain this** button that sends the finished plan and its reasons to a small model, which
  only rewrites them. It can't change the picks.
- Or reading a strategy typed in plain words ("slow and bulky") into settings for the scoring.

Prices on 2026-12-14: Claude Haiku 5.5 and GPT-6 Luna both cost $0.10 per million tokens in and
$0.50 out. The full test prompt would be roughly $3 per 1,000 uses; a finished plan is much shorter,
so less. It would need sign-in, a daily limit per user, saved results, prepaid credit with auto-reload
off, the API key on the server, and a check of the provider's rules on users under 18. Gemini's free
tier is out: its terms don't allow it for users in the EEA, UK or Switzerland, and they exclude apps
likely to be used by under-18s.

## Open questions

1. **Where it shows:** only the matchup page (this plan), or also on the Matchup Planner's cards?
2. **Average or worst case:** should plan B be the safest lead, or the best on average? The plan is
   to start with an even mix and settle it in phase 4.
3. **Shared matchups:** a saved plan is shared like any other. Should the card itself show to people
   viewing a shared team? The plan is no.
