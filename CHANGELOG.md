# Changelog

What shipped and when — a record of the project's progress, not a public release notes page.
Newest first, grouped by version (0.1.0 is grouped by date inside, from before versioning started). [PLANNING.md](./PLANNING.md)
holds the reasoning behind each change; this file is the short "what and when".

Format loosely follows [Keep a Changelog](https://keepachangelog.com): **Added**, **Changed**,
**Fixed**, **Removed** under each version. New entries go under "Unreleased"; every push to main
(or merge request) becomes the next patch version (0.2.0, 0.2.1, 0.2.2, …): "Unreleased" is
renamed to that version and date, `package.json`'s version is bumped to match, and the commit is
tagged `vX.Y.Z`. The minor or major number only changes when the project owner says so.

## 0.3.65 — 2026-12-26

### Added

- Calcs: clear every calc marked "Set changed" on the team at once, from All or a Pokémon's ⋮ menu.

### Changed

- Calcs opens on All, which shows how many calcs are saved and has its clear options as buttons.
- Speed Tiers, and a team's Speed tab, use the Pokémon Champions icons.

### Fixed

- The ⋮ menu no longer opens outside the screen when its button is near the left edge (Calcs, All).

## 0.3.64 — 2026-12-26

### Fixed

- Team Builder: Regidrago's Dragon's Maw and Ursaluna's Mind's Eye no longer show as illegal when pasted.
  Our data had them with a curly apostrophe; moves like King's Shield too.

## 0.3.63 — 2026-12-26

### Added

- Matchup Planner: "Add opponent" and Edit open the Team Builder instead of a form. Paste a team or a
  Poképaste link (Import / Export, or anywhere on the page), or build it by hand; what you don't know
  stays blank (a species is enough). Your own lists only; prep groups keep the form.
- Team Builder: Import / Export has a Poképaste link field, for your own teams too. Add a link and its
  team is read in, ready to save; it names a team that has no name yet and is kept as the team's link.
- Team Analysis: "All" in Calcs shows every saved calc of the team at once, each with the attacker and
  the target. It replaces "Other".

### Changed

- Taking a Pokémon off a team deletes its saved calcs, instead of leaving them behind with no
  hint of whose they were. Removing one says so first; swapping or importing over it offers an Undo.
- Small Pokémon pictures (Calcs, the Matchup Planner, the team switcher, the Damage Calculator, Metagame, search lists and
  others) are the Pokémon Champions icons, easier to tell apart. Bigger ones keep the artwork.
- Matchup Planner: Mass import opens in a dialog instead of pushing the list down the page.

### Fixed

- Matchup Planner: re-pasting an opponent's team in another order keeps your plans' expected picks
  and notes on the same Pokémon. A Pokémon that's gone loses them.

## 0.3.62 — 2026-12-17

### Added

- The response plan, worked out by code (`src/lib/response`, docs/response-plan.md): a lead and back
  for one opponent, and why your usual plan struggles. Not in the app yet, only as a script that
  prints it for two pastes (`npm run response-plan`).

### Fixed

- A Tatsugiri pasted as "Tatsugiri-Curly" is recognized as Tatsugiri (stats, types, calcs).

## 0.3.61 — 2026-12-17

### Changed

- Matchup Planner: click an opposing team's name to rename it in place (Enter saves, Esc cancels). Its
  matchup page opens from the icon beside the name.

## 0.3.60 — 2026-12-16

### Added

- Matchup Planner: reorder an opposing team's Pokémon: drag one onto another, or tap it and use the
  arrows in its card. Your plans and notes follow them. Not in prep groups, where the team is shared.

## 0.3.59 — 2026-12-15

### Added

- Metagame: a common team's details show its typical sets: a real team sheet, the one closest to what
  everyone runs, with how many share each item and moveset and what else they run.
- Metagame: "Add to Matchup Planner" on common teams, winners and runners-up.

## 0.3.58 — 2026-12-15

### Added

- Metagame: open a common team (Teams tab, or Top teams → Most used) to see how it does across
  tournaments: what it loses most to, what it does best against, and its best run round by round.
  Records that could be chance say so. A winner or runner-up shows its run too. Cores and teams open
  from their tabs.

## 0.3.57 — 2026-12-15

### Fixed

- Metagame: events of about 970 teams or more are saved. They were too large for one document, so
  Stuttgart and Las Vegas were missing from M-C. The job now shows as failed when an event can't be
  fetched or saved.

## 0.3.56 — 2026-12-15

### Added

- Metagame: choose **Official** or **All tournaments**. All adds community tournaments from Limitless
  (50+ players, team lists, best-of-three), refreshed daily and shown over the last 14 days. Official
  stays the default, and the only source for the team analysis. Admin → Meta events lists them too, to
  exclude or rename one.

### Fixed

- Metagame: Regulation M-D has its dates, so its events no longer count as M-C. An event goes by the
  regulation its title names, else by its date. If none of its teams use a Pokémon new in M-D, it
  counts for M-C (Las Vegas, December 4-6, was still played under M-C).

## 0.3.55 — 2026-12-15

### Fixed

- Damage Calculator's 2v2 mode (preview): Fake Out no longer stops a Pokémon it can't. It fails on
  Ghost types (unless its user has Scrappy), in Psychic Terrain on grounded targets, and on Armor
  Tail, Queenly Majesty or Dazzling holders and their partners (Mold Breaker ignores those), and the
  turn says so. Inner Focus, Shield Dust and Covert Cloak take the damage but don't flinch.

## 0.3.54 — 2026-12-14

### Fixed

- Team analysis: Mega Floette's Fairy Aura now counts. Its Fairy moves (and Fairy moves used against
  it) were calced without the ×1.33, so Threats, Meta matchups, watch-outs and suggested combinations
  missed some of its KOs.

## 0.3.53 — 2026-12-13

### Added

- Team Builder: while the calculator is open, the Stat Points table has a Stage column (+6 to -6)
  for your Pokémon's boosts in the calcs, like the opponent's and the Damage Calculator's. They
  reset when you open another Pokémon.
- Damage Calculator (and the Team Builder's): a Commander toggle on Dondozo, beside its HP and
  Status, sets Atk, Def, SpA, SpD and Spe to +2 at once (Tatsugiri's Commander); off puts them
  back to none. It shows as on whenever all five are at +2.

### Changed

- Damage Calculator: the saved Pokémon beside each side lose their copy and remove buttons; like
  the Team Builder's calculator, right-click a tile (or long-press it on touch) for Copy and
  Remove.
- Damage Calculator, wide screens: the Field column between the two Pokémon drops the "Gengar
  side" / "Dondozo side" labels (each column sits by its Pokémon; the narrower screens' Field
  drawer keeps them), and the site's credit moves to its bottom in place of the footer.
- Damage Calculator: the move lists drop their "click a move to see details" line, as in the
  Team Builder's calculator (the result card says it).

### Removed

- The footer's Buy me a coffee button (and its "Enjoying this project?"); the credit and the
  disclaimer stay.

## 0.3.52 — 2026-12-13

### Fixed

- Team Builder: the side panel (Notes, Calculator, Calcs) is always the screen's
  height on desktop and pins just below the site header, so its tabs stay in view and only its
  content scrolls. Before, it slid under the header and its bottom was cut off until you scrolled.

### Changed

- Team Builder: the side panel's Analysis is hidden for now, and its tabs read Notes, Calculator,
  Calcs. The toolbar's matching buttons only show while the panel is closed; open, its own tabs
  switch between them, so the two rows no longer repeat each other. Import / Export moved next to
  the regulation, with the team's name.
- Team Builder: on the Pokémon's picture, the nickname box is at the bottom and the Mega toggle at
  the top right (on phones its types move to the top left).
- Team Builder: the list under the form (Pokémon, items, abilities, moves, Stat Points) is as tall
  as the screen leaves it on desktop, so the page doesn't scroll, only the list does. Before, it
  was 60% of the screen whatever was above it, and the page scrolled.
- Team Builder calculator: the opponents (their tiles and the "+") are a column on the right of
  the opponent's editor instead of a row above it, so the editor starts higher. Phones keep the
  row. Copy and Remove moved off the tiles into a menu: right-click a tile, or long-press it on
  touch.
- Team Builder calculator: a more compact result card, in one row: the two Pokémon, the calc
  line and its rolls, then copy and save stacked on the right. The move lists drop their
  "click a move to see details" line, which the card already says.
- Team Builder calculator: the Field is a bar pinned to the bottom of the panel, summing up
  what's on: doubles or singles, weather, terrain, Fairy Aura, Gravity, then each side's own
  conditions under its Pokémon's name (e.g. "Raichu: Helping Hand · Venusaur: Reflect"). Clicking it slides the field's settings up over the panel,
  like a drawer; the bar, a click outside or Esc closes them.

### Removed

- Team Builder: no site footer (credit and Buy Me a Coffee), on a new team or a saved one's edit
  page.

## 0.3.51 — 2026-12-09

### Changed

- Damage Calculator: Last Respects and Rage Fist show their power. Each Effect option reads
  "Effect 2 · 150 BP", and the calc line names it, as Showdown does:
  "Last Respects (150 BP) vs. …".

## 0.3.50 — 2026-12-08

### Added

- Team Builder: a Notes panel beside the builder, for what's left to build, ideas to try or
  general thoughts. Saved with the team (and its copies), for every team and box; not part of a
  shared team or its snapshots.

### Fixed

- Damage Calculator: Dragon's Maw now boosts Regidrago's Dragon moves by 1.5x. The ability's
  name was spelled with a curly apostrophe in the species data, so the boost never applied.

## 0.3.49 — 2026-12-08

### Changed

- Metagame: a regulation with no official tournament data yet shows the previous regulation's
  metagame, under a banner saying so with a link to the Team Library's sample teams.

## 0.3.48 — 2026-12-08

### Added

- Team Library: Regulation M-D, from the VGCPastes Repository's new M-D tab.

## 0.3.47 — 2026-12-06

### Added

- My Teams: teams still being built get a "WIP" label — fewer than six Pokémon, or one without
  moves or Stat Points — worked out automatically. They're kept out of All teams and the folders
  and listed under an "Under construction" entry in the folder panel instead (whatever folder
  they're in); a search still finds them.
- Matchup Planner: lists of your own beside My opponents — private (no sign-in needed), made
  from the list menu's "New list…", renamed or deleted from the bar above them (deleting puts
  their teams back in My opponents). An opponent's ⋮ menu has "Move to list…": to My opponents,
  one of your lists or a prep group, with its variants and your plans.
- Matchup Planner: an opponent's ⋮ menu has "Copy to Regulation M-D" (the next regulation) — it
  copies the team, its variants and your plans there and keeps it where it was.
- Matchup Planner: plans only finished teams — teams under construction aren't offered, and
  when your current team is one, the planner uses your first finished team instead.
- My Teams: a complete team's ⋮ menu can mark it under construction by hand (a full team still
  being tuned), and unmark it; an incomplete team is WIP until it's complete.
- Boxes: like Showdown's, a box holds up to 30 Pokémon you'd like to use but aren't on a team.
  My Teams has a Boxes entry (with Create box); a box opens in the Team Builder, and its sets
  show in Your sets when you pick that Pokémon on a team (or Copy one and paste it in). Boxes are
  tagged by regulation like teams, show in All teams too, and stay out of the folders, the team
  switcher, the planners and the Damage Calculator. A box's Pokémon show ten to a row in My Teams, and the Team Builder leaves
  out the team weakness strip for a box.

- My Teams: a collaborative team can be tagged with another regulation (its "+"), so it shows
  under M-D too; its owner can then remove the old one, which moves the team's prep group along.

### Fixed

- My Teams: going back from a team returns to the folder panel entry you had open (Under construction, Boxes, a folder…) instead of All teams.
- My Teams: dragging a team shows a line where it'll land, above or below the row you're over,
  and dropping it on the next row down now moves it (it used to stay put). Collaborative teams
  can be dragged too — your order for them is yours (kept with your folders), so teammates'
  lists don't change. Teams saved with the same position no longer refuse to move.
- Team Builder: Your sets leaves out sets with no moves or no Stat Points spent.
- Team Builder: Your sets shows archived teams' sets only after Show all.
- My Teams: the list shows loading until your collaborative teams and folders are in, instead of
  showing your own teams first and reshuffling when the collaborative ones arrive.
- My Teams: a team's ⋮ menu is no longer cut off when it's the only (or last) row.

## 0.3.46 — 2026-12-05

### Fixed

- Dragon Darts in doubles: the calculator now defaults to one dart at each foe (1 hit), with a
  "2 on one" choice for when the other foe can't be hit (Protect, a Fairy type, fainted). The
  2v2 turn splits the darts when both foes can be hit and sends both at one when the other is
  immune or fainted. Singles is still 2 hits.
- Damage Calculator: the Pokémon picker lists the current regulation set in Admin (Regulation M-D's
  new Pokémon like Heatran were missing — it was still listing the built-in M-C roster).

## 0.3.45 — 2026-12-03

### Added

- Damage Calculator: "Save to team" on your side — once you've changed one of your team's Pokémon
  there (item, ability, moves, Stat Points, nature), save it back onto the team without going to
  the Team Builder.
- Calcs: saved calcs worked out with Helping Hand or a stat stage show it on their card ("HH",
  "+2 Atk", "−1 Def").

### Changed

- Team Builder: the calculator panel remembers its opponents and field for the browser tab's
  session — closing the panel, switching its view or leaving the page no longer resets it.
- Team Builder: the calculator panel is laid out for the panel's width — the result across it, the
  opponent's roster as a row on top, moves two by two, no card inside the card.
- Damage Calculator: your side keeps your changes (Pokémon added, items, Stat Points…) when you
  leave the page and come back, until you pick another team; Pokémon you left as loaded still pick
  up later edits made in the Team Builder.
- Damage Calculator and the Team Builder's calculator: a terrain-setting ability (Psychic Surge,
  Electric Surge…) now sets the terrain, as weather abilities set the weather, and changing a
  Pokémon's ability applies its weather or terrain too.
- Calcs: a calc's delete button is a trash can, so it isn't mistaken for closing the popup.

## 0.3.44 — 2026-12-02

### Fixed

- Damage Calculator: Dragon Energy's power now drops with the attacker's HP, like Water Spout and
  Eruption (set it with the current HP slider).

## 0.3.43 — 2026-12-01

### Added

- **Regulation M-D support.**
  - **Mega Tatsugiri** has its ability, **Premium Grade** (+1 Sp. Atk on switch-in; the English name from press coverage, Japanese 特上), on all three forms. Plain "Tatsugiri" (Curly, as Showdown writes it) holding Tatsugirinite now Mega Evolves too — it didn't find its Mega form before.
  - **Battle Bond Greninja**: Showdown's "Greninja-Bond" is recognized, with normal Greninja's stats (Champions has no Ash form: Battle Bond raises Atk, Sp. Atk and Speed once after a KO) and a sprite.
- **Damage Calculator: Toxic Boost and Flare Boost.** A poisoned Toxic Boost Pokémon's physical moves (Zangoose with Toxic Orb, new in M-D) and a burned Flare Boost Pokémon's special moves hit ×1.5.

## 0.3.42 — 2026-12-01

### Added

- **Team page: suggested lead/back combinations — built, but hidden** (from everyone, staff included) until it's revisited; turning on the `suggestedCombinations` flag in Admin → Features shows it. On the Strategy tab it scores every four of your six and every lead pair against the 20 most-used meta sets by rules (answers, turn-one roles, one Mega per four) and offers the best three to add as combinations.

## 0.3.41 — 2026-12-01

### Changed

- **My Teams: a cleaner folder panel.** A folder's ⋮ no longer sits on every row as a bordered circle: it takes the count's place on hover (and on the open folder). The panel collapses to a slim rail of icons with the › beside "Folders" (‹ brings it back; remembered in this browser), and All teams has its own list icon so it isn't mistaken for a folder.

## 0.3.40 — 2026-12-01

### Changed

- **Damage Calculator: the 1v1 / 2v2 switch sits on the title's row**, at its right, instead of on a row of its own.

## 0.3.39 — 2026-12-01

### Added

- **Team Builder: Stat Point benchmarks.** Under the Stat Points table, what a few more points would buy against the 20 most-used Pokémon's common sets — "+3 Atk → OHKO Life Orb Modest 2 HP / 0 Def Gholdengo with Flare Blitz", "+2 Spe → Outspeed Bold 0 Spe Pelipper (85)" (their set named like a calc line: item, nature and the Stat Points that matter), or HP plus Def/SpD to survive a hit that OHKOs you — the fewest points for each, cheapest first, with Apply when your free points cover it.

### Changed

- **Metagame: tighter, easier-to-read lists.** In the Pokémon, Megas, Cores and Teams tabs the numbers now sit right after the Pokémon instead of across the page, rows are shorter (about 22 Pokémon per screen instead of 16), and Cores and Teams have a header row instead of a small label on every number. Each column header explains itself on hover (dotted underline). Win rate is coloured only when it's clearly off 50% (more than 3 points), the Top teams row puts the runner-up right after the winner, the search box shows its whole hint, and the usage-by-event chart's event names are bigger.

## 0.3.38 — 2026-12-01

### Added

- **Team Builder: calcs travel with your sets.** Using one of "Your sets" (a Pokémon as you built it on another team) now also brings the calcs that team saved for it — each line once, flagged "Set changed" if they don't match the set you end up with; the set's row says how many ("· 5 calcs") and a toast confirms what came over.
- **Team Builder: a Calcs view.** Beside Analysis and Calculator, the builder's panel has "Calcs": the Pokémon you're editing in the grouped By KO view from the team page — offensive and defensive, OHKO to 4HKO+ one under another (empty groups left out), with the roll switch, "Set changed" flags and the tile popover — following whichever Pokémon you open. Your saved calcs first: Meta calcs start off there (one tap turns them on).
- **Team Builder: several opponents in the calculator panel.** The opponent now has a roster strip like the Damage Calculator's: "+" adds another, the save icon keeps a copy, and each opponent keeps its own set, boosts and Mega toggle while you switch between them (Rillaboom and Sneasler for your Incineroar, say). Import of a whole team fills the strip. Kept for the session.

### Changed

- **The team switcher moved from the header to the Matchup Planner.** The header no longer shows your active team's six Pokémon; on the Matchup Planner the toolbar now reads "Planning [your team] vs [My opponents] [Regulation]" — the team pill opens your teams for the page's regulation (plus "Manage teams in My Teams"). Phones keep the bottom team bar there.

### Fixed

- **Calc tiles keep one height.** A long move name ("High Horsepower") now stays on one line, cut with "…", instead of making its tile taller than the others; the full name shows on hover and in the tile's popover.

## 0.3.37 — 2026-11-30

### Changed

- **Admin → Regulations: a cleaner editor.** It opens on what's different from the regulation it was copied from — the Pokémon, Mega Stones and items added (green) or removed (red) — then one list at a time in tabs (Pokémon · Mega Stones · Items) with one search that filters it and offers what's missing to add. Pokémon are a grid of sprite tiles (× on hover), Mega Stones a tile per stone showing the Mega when it's on, items an icon grid.

## 0.3.36 — 2026-11-30

### Added

- **Admin → Regulations.** Prepare a new regulation before it starts: create it as a draft copied from another (the current one, usually), then set its legal Pokémon (search to add; new ones are marked against the regulation it was copied from), held items and Berries, and which Mega Stones are on — every Pokémon with a Mega Evolution in the data offers its stone. A draft only shows to admins and moderators (marked "(draft)" in the regulation pickers); "Make current" makes it the regulation the whole app defaults to, on the day. The regulations in code (M-A, M-B, M-C) stay as they are and can be made current too. Saved to one settings doc the site reads on the server, so pages pick changes up within about 10 minutes.

### Changed

- **Mega Heatran's ability is Water Compaction** (Defense +2 when hit by a Water move), as announced for Regulation M-D. Mega Tatsugiri's new ability (Special Attack +1 on entry) isn't named officially yet, so it keeps its base ability for now.

## 0.3.35 — 2026-11-30

### Added

- **Damage Calculator: 2v2 mode (preview, behind the `calc2v2` flag).** A 1v1 / 2v2 switch over the calculator; 2v2 takes two of each side's roster and plays one turn: the four in move order (priority, then Speed — Tailwind from the Field, a Trick Room switch), what each side's two do together to each of the other's ("Both on Incineroar: Close Combat + Wave Crash, together 106 – 125% — KO"), and the turn as it goes — Fake Out first (its target doesn't move), Intimidate on entry (White Herb and the abilities that block it counted), spread moves hitting both at ×0.75, each side on its target (auto: one it can KO, the faster first) and a Pokémon fainted before its turn not moving — with the HP left. A Roll switch picks the damage roll. Protect, switching, redirection and recovery aren't modelled. Staff see it (with the "in development" banner) until the flag is turned on in Admin → Features.

## 0.3.34 — 2026-11-29

### Added

- **Damage Calculator: switch a Pokémon's types.** For the moves that change them — Soak makes it Water, Forest's Curse adds Grass, Burn Up drops Fire — each side has a types button beside its Pokémon picker: it shows the Pokémon's types and opens every type to pick one or two (a third replaces the second), with "Back to its own" to undo. The calc uses them both ways: the defender's for type effectiveness, the attacker's for STAB. When they differ from its own, the calc line says so ("… vs. 32 HP / 0 SpD Water-type Sylveon"), so a saved calc keeps it. It's for the Pokémon it was set on — picking another drops it. Also in the Team Builder's calculator.

## 0.3.33 — 2026-11-29

### Added

- **Team Builder: live typing.** Once a team has two Pokémon, right beside its tiles the builder shows what its typing looks like as you build — "Weak to" the types two or more of it are weak to (and more are weak than resist, or three or more are weak), each with how many, and "Can't hit SE" the types nothing on it hits super effectively — or "No typing holes". Hover a type for the counts. Same rules as the Coverage tab (types, abilities, Mega forms, Air Balloon); on phones it gets its own line under the tiles. The "6/6 Pokémon" count there is gone.

## 0.3.32 — 2026-11-29

### Added

- **Team Builder: your sets from your other teams.** When you have a Pokémon on other teams, a "Your sets · 4" chip beside the sprite opens a list of it as you built it there — item, nature, Stat Points, moves and the teams it's on — with "Use" to fill the slot with that whole set; it stays out of the way until you open it. The same set on several teams shows once (whatever the move order), active and recently edited teams first, archived ones last; the set the slot already holds says "In use". No chip when you have none.
- **Nicknames.** A paste's nickname ("Sparky (Raichu) @ Light Ball") is kept instead of dropped, and Copy / Export write it back the same way. The Team Builder has a Nickname box over the top of the sprite, like Showdown's (optional, up to 12 characters, empty for none), the builder's slots are named "Sparky (Raichu)", and a team's Overview card shows it as a small label over the top of its image (the card keeps its size). It's never calced on, and changing the Pokémon starts it fresh.

## 0.3.31 — 2026-11-29

### Fixed

- **Threats: Intimidate.** The threat calcs always dropped an attacker's Attack by one against an Intimidate holder. Now a White Herb restores it, Clear Amulet and abilities like Clear Body, Inner Focus, Own Tempo, Oblivious and Scrappy block it, Guard Dog, Contrary and Defiant end up raising it, and Simple doubles it. A White Herb Sneasler now OHKOs a Sitrus Berry Incineroar with Close Combat, so it counts as its answer.

### Added

- **Admin → Meta sets: spreads by nature.** Besides "All sets" and an item's set, a Pokémon's common natures (run by 10%+ of its teams, up to three) each get a pill — "Careful · 44%", "Impish · 22%" — and a spread of their own. A meta set uses its item's spread first, then the spread for the nature its team sheets show, then All sets, then the estimate — so the meta calcs, Threats, watch-outs and Meta matchups calc a Careful Incineroar and an Impish one with their own Stat Points. With a nature picked, the suggested spreads list only that nature's.

- **Team → Analysis → Calcs, grouped by KO.** The Calcs tab now shows one of your Pokémon at a time — pick it from the roster beside the search — with its offensive calcs (a blue panel, "Rillaboom hits them →") and defensive calcs (a red one, "← they hit Rillaboom") each in four columns: OHKO, 2HKO, 3HKO, 4HKO+, most damage first. A Roll switch (Low · Medium · High, High by default) picks the damage roll the columns, HP bars, order and search highlights use — a 93–110% hit is an OHKO on High and a 2HKO on Low (recovery like Leftovers isn't counted). Each calc is a tile with the other Pokémon, the move, a bar of the HP left after the highest roll and the damage range; hover it (tap, on a phone) for the whole calc line, and remove a saved one from there. Notes stay as text below. This replaces the list of calcs under each Pokémon's card (a shared team's page keeps the list).
- **Calcs search shows who handles a Pokémon.** In By KO, searching a Pokémon (e.g. "ghol") marks your roster: green for the ones that can OHKO it, red for the ones it can OHKO, half and half for both — from your saved calcs and its most common meta set (any meta Pokémon, not only the most-used); hover one for the moves and numbers. The search sits at the end of the Analysis sub-tabs; the card's header shows the Pokémon with "Saved calcs" and "Meta calcs" chips (show or hide each) and a ⋯ menu (Clear this Pokémon's calcs, Clear all calcs) under its name, and the roster on the right. On phones the roster is a bar fixed to the bottom of the screen (like the Matchup Planner's), and the header is just Roll on one side and the chips on the other; the KO groups stack at full width.
- **Meta calcs.** Beside your saved calcs, By KO works out calcs against the 20 most-used Pokémon of the recent events (each with its most common set), both ways — the same calcs as the Threats tab. They're never saved, carry a "Meta" tag (saved ones are white cards), and a Pokémon you already have a saved calc against keeps only yours. "Meta calcs" turns them off.
- **Calcs that no longer match your set are flagged.** A saved calc whose Stat Points, nature or move no longer match your Pokémon as it is now gets a "Set changed" mark saying what changed, in both views — redo it in the Damage Calculator. The calculator's lines now write the nature's sign like Showdown ("27+ SpA"), so a nature change is caught on calcs saved from now on (older ones are checked for Stat Points and moves).

### Changed

- **Threats: who answers a threat.** One of yours now answers a threat when it wins the trade of hits: it KOs it in fewer hits (three at most) than the threat needs to KO it, or as many while moving first. This replaces fixed cut-offs ("2HKOs it while taking under half", "takes a quarter at most and 3HKOs it") that missed close calls — a Swampert whose Wave Crash does 49–58% to a Chople Berry Incineroar that does 22–27% back now counts, and so does a Sneasler that 2HKOs it before it moves. It's still one-on-one: Leftovers or Sitrus Berry recovery and two of yours sharing a KO aren't counted. The same rule judges Meta matchups.

## 0.3.30 — 2026-11-28

### Changed

- **Team Builder: Pokémon Champions movepools.** The move lists of the 259 Pokémon in Champions' roster now come from Showdown's Champions data instead of every move they ever learned in past games — so leftovers like Attract, Confide and Double Team are gone, and so are moves Champions really took away (Incineroar and Kingambit no longer learn Knock Off; Rillaboom loses Darkest Lariat). Moves they were missing are in: Rotom's Heat, Wash, Frost, Fan and Mow forms now get Rotom's own moves (Volt Switch, Thunderbolt, Will-O-Wisp, Protect…), Floette-Eternal gets Light of Ruin, the Simisage trio Fake Out, Starmie Ice Spinner, Lopunny Mach Punch. Pokémon outside the roster keep their old lists, and the admin's learnset corrections still apply on top. A saved set with a move its Pokémon no longer learns keeps it, marked Illegal.

## 0.3.29 — 2026-11-28

### Changed

- **Admin portal.** Every admin page now sits in one portal: a bar (VGC Box Admin, back to the app, your account) and a menu of every page grouped by what it feeds — Metagame (Meta events, Meta sets, Archetypes), Matchup Planner (Seasons, Default teams), Team Builder (Learnsets), Site (Features, Users; admins only) — down the side on desktop, a scrolling row on phones, with the page's title and what it's for above it. A new /admin home lists them all. The pages' own headers with their "X →" links are gone, and so is the site footer on admin pages.

### Added

- **Admin → Meta sets: suggested spreads.** Picking a Pokémon reads the Team Library pastes (with Stat Points) of teams like the meta's common teams with it — sharing 5 of their 6 Pokémon — and lists their spreads (nature and Stat Points), the owners' own pastes first (VGCPastes' extracted ones are often read off a screenshot or a rental), then the most common; on an item's set, the ones run with that item ahead. Each shows how many pastes run it and how many by their owner. "All pastes" switches to the Pokémon's 40 newest pastes of any team. Megas are kept apart from their base form. Alike spreads are grouped into families — the same nature, each stat in the same band (max 25–32, some 13–24, a bit 3–12) — e.g. "Adamant · Max Atk · some HP · a bit of Def, SpD, Spe", with their totals and best-backed exact spread; open one to see each of its spreads. "Use" puts a spread in the editor; saving stays yours.

## 0.3.28 — 2026-11-23

### Added

- **Admin: Default teams (/admin/default-teams).** The Matchup Planner's default opponent set for a season, team by team, beside the metagame's most common teams from event results (recent events or the whole regulation). Each default shows whether it's still a common team; a common team not yet in the set can be added (named first; its sets come from a finalist's open team sheet with exactly those Pokémon, else each Pokémon's most common set), a team can be added from a paste, and a default can be removed. Linked from Seasons and Features. A **Winners** tab lists each event's winning team (newest first, from its open team sheet) to add, and a 🏆 **Winner** label marks any team — default or common — that won an event. The common teams sort by **Top cut** (default — how many made the top cut with it), Usage, or Win rate (teams with fewer than 30 games last), and each shows how many made the top cut. Each default team shows its own usage — players who brought it, how many made the top cut, its win rate — or "Not brought" with the closest team that was (five of its six), so you can tell which to remove. Both columns have a search box — a team's name, or one or more Pokémon and items ("garchomp incineroar" finds teams with both), as in My Teams. It comes from new `meta/{regulationId}/teamUsage/{all,recent}` documents the metagame job writes (every full team's counts, trimmed to fit Firestore's 1MB if needed; staff-only read in firestore.rules).

## 0.3.27 — 2026-11-20

### Added

- **Team Overview: an "Add Pokémon" card.** A team with fewer than six Pokémon shows a dashed "+" card after the last one, like the Team Builder's "+" tile; it opens the builder ready to add one.
- **Team Overview: remove a Pokémon.** Each card has a trash icon in its corner (on your own or a collaborative team, not a view-only sheet); it asks first, like the Team Builder, and updates the plans, combinations and logged games that picked it.
- **"In development" banner for staff.** When a moderator or admin views a section or tab that's switched off for everyone else (a section whose flag is off, the team page's Threats or Meta tab while they're previews, Speed tiers' Speed line), a slim amber banner under the header says only moderators and admins can see it.

### Changed

- **Team Overview: Copy at the foot of each card.** Copying a Pokémon's Showdown export is now a labelled "Copy to clipboard" button at the bottom of its card (view-only sheets too), instead of an icon in the corner.
- **Team Overview: empty move slots.** A Pokémon card always shows four move slots; ones without a move show as empty pills, so a Pokémon with no moves yet no longer leaves a blank gap.

## 0.3.26 — 2026-11-18

### Added

- **Strategy → Auto-detected watch-outs**: in place of the free-text notes, a live list of what the team's data says
  to watch for — threats nothing answers or that hit hardest (with the Pokémon they OHKO), meta teams the calcs say you're weak against, archetypes teams like
  yours lost to in real games, types you're weak to or can't hit, and set problems. It updates as the
  team changes and each group links to its tab. The
  threat, set and matchup lines follow the Threats and archetype previews' flags. Its threats
  group is **Be careful with** (tiles with each set's item), and you can add any meta Pokémon to it by hand (the "+" tile): it
  gets the same card from the calcs, marked with a star and "Added by you", and stays until you
  remove it (saved with the team, and in its versions). Its matchups group is **Prep for**: the
  archetypes the calcs score unfavored for you or teams like yours lost to in real games, each with
  a specific common team of it — the one that scores worst for you — shown as roster tiles with
  items. The members that make it a challenge (the same rule as Be careful with) stand out, the
  rest fade. Any tile opens its threat card, calced in the field it fights in beside its partners
  (Incineroar in Charizard's Sun) — which says why it's a threat, most important first: what it
  OHKOs, who answers it (and who covers a setup answer's turn), what the weather or terrain does
  ("Charizard's Sun powers up its Flare Blitz and weakens your Wave Crash."), who it
  moves before; then each of yours on one line, its hit and yours back.
  A **Prep in Matchup Planner** button adds the team to your opponents.
  The Strategy tab's free-text notes ("Weaknesses &
  watch-outs") are gone: a team that already has some keeps them, editable, below the card, with
  "+ Add to notes" on each line to copy it there.
- **Auto-detected groups collapse**: click Be careful with, Prep for or Typing to fold it (with
  its count); remembered on this device. An archetype to prep for with no common team of it
  shows as its archetype chip (tempo color; why, and its game plan, on hover).
  Typing shows each weak type like the Coverage tab's Watch out: the type, then who's weak to it
  and who resists it as sprites (4×, ¼× and immunities badged); types nothing hits super
  effectively as type chips.
- **Add teams to Prep for by hand**: "+ Add a team" lists your Matchup Planner opponents (this
  regulation's) and the common meta teams, each with its six sprites and items and its archetype,
  searchable by name, archetype or Pokémon. One added is listed first, starred, with what the
  calcs say ("the calcs say Even") and its tiles and cards — an opponent calced with its own sets,
  under its name — until you remove it; saved with the team and its versions. An archetype listed
  only from real results (its chip) folds into a team of it you added, its real results with it.
- **Prep in Matchup Planner knows a team you already have**: when an opponent there has the same
  six Pokémon (any sets), the button reads "✓ In Matchup Planner" (its name on hover) and opens
  the planner instead of adding a near copy.

### Changed

- **Pokémon cards wait for you**: a Pokémon's hover card (sets, Speed, moves) opens once the
  pointer has rested on it for a second, so passing over a row of picks doesn't flash a card
  for each; keyboard focus still opens it at once.
- **Team page tabs stay in view**: the tabs bar, with Collaborate and Share now on its right,
  stays pinned below the site header as you scroll; the breadcrumb sits above it.
- **Common combinations say more**: white cards that stand out from the page; name each one in
  place of "Combination 1", with **labels** for what it's for beside it — "vs Trick Room", "vs
  Sun" (every main archetype suggested) or anything you type; its **record** in the tournament
  games you logged with those four ("Record 7–2 (78% win rate)" — picks aren't logged as lead or
  back, so any order counts). Each one collapses (its chevron, or "Collapse all") to its title,
  labels, record and picks in one row — the notes hidden — remembered on this device.
- **My Teams**: a team's ⋯ has **Copy team** (its Showdown export text, to paste anywhere) instead
  of Duplicate on desktop, which has its own button beside the ⋯. Phones keep Duplicate in the ⋯.

### Fixed

- **"A or B" slots show their Pokémon card**: hovering the first Pokémon of a split slot
  (Back 2 with an alternative) showed a white triangle — the card was cut to the slot's diagonal
  half. It now opens in full, like any other slot's.
- **Answers after setting up**: the threat calcs now count one of yours that KOs a threat after a
  setup move — Swords Dance, Nasty Plot, Calm Mind, Dragon Dance and more — when a partner can cover
  the turn with Fake Out, Follow Me or Rage Powder, at the boosted stage (Intimidate included: a
  Swords Dance Sneasler is +1 into Incineroar, and its Close Combat KOs). It shows as "Sneasler
  (after Swords Dance)", and in the cards as "KOs it after setting up" with the boosted hit and who
  covers the turn. It counts as half an answer, so a threat answered directly once and by setup
  stays in Be careful with.
- **Threats and watch-outs read more like a player would**:
  - A Pokémon that walls a threat (takes a quarter at most and 3HKOs it back) now counts as an
    answer — Floette against Mega Dragonite.
  - Auto-detected lists only threats nothing answers, or only one of yours does ("only Raichu
    answers it") — not ones two of yours handle. They show as Pokémon tiles — a red dot on one nothing
    answers; hovering a tile (tapping, on a phone) opens its card: who answers it, its
    set, the weather or terrain the calcs ran in — only when it changed a hit, a Speed or a
    priority, credited to who sets it ("Calced in your Grassy Terrain (Rillaboom)"; a threat with
    none of its own fights in your team's), with an asterisk on the hits it changed — and against each of yours its best hit, whether that's an
    OHKO, an OHKO on a high roll or a 2HKO, who moves first, and your best hit back. Its "+ Add to
    notes" copies the full detail.
  - In Meta matchups and the watch-outs, a meta Pokémon fights in its partners' weather and
    terrain: Chlorophyll Venusaur beside Charizard Y is in sun and outspeeds accordingly. Weak
    cores ("Charizard Y + Venusaur") are listed too.

## 0.3.25 — 2026-11-16

### Added

- **Team versions**: save a team as it is now ("Before Puebla") from its page's ⋯ → Versions, and
  later see what changed since each one (Pokémon added or removed, items, abilities, natures, moves,
  stat points, strategy), view it, restore it, duplicate it as a new team, or delete it. A version
  keeps the build and the strategy (combinations, notes, calcs, Speed pins), not the team's name,
  regulations, folder or sharing. Restoring saves the current team first as an automatic version,
  so it can be undone, and plans and logged games that pick from the roster follow each Pokémon. Up
  to 20 per team; synced, and shared with the members of a collaborative team. A shared link never
  includes them, and a duplicated team starts without them.

### Fixed

- **Damage calculator**: Scrappy (Mega Lopunny) and Mind's Eye (Mega Ursaluna) now let Normal and
  Fighting moves hit Ghost types — they showed "immune". Close Combat into Gengar is resisted
  (Poison), not ×0, and the calc line names the ability. The Threats and Meta matchups tabs, which
  use the same calcs, follow.

## 0.3.24 — 2026-11-16

### Added

- **My Teams: tournament results** beside each team's name when it has tournaments logged — best placing, win
  rate, matches (with the record) and how many tournaments, e.g. "Best #1 of 10 · 83% wins · 6
  matches (5–1) · 1 tournament". It opens the team's Tournament stats.

### Changed

- **Team page sections**: the nine pill tabs are now five underline tabs on their own row —
  Overview, Strategy, **Analysis** (Coverage · Threats · Speed · Calcs), **Meta** (Meta matchups ·
  Tournament stats) and Matchups — with a group's views as sub-tabs. They no longer look like the
  action buttons, and new views go into a group instead of growing the row. Phones scroll the row
  sideways instead of the section picker. `?tab=` links still open the same view.
- **Team page actions**: just **Copy team** and a ⋯ menu — Duplicate (a copy without the share
  link or collaboration, opened right away), Add to Matchup Planner (was "Add to opponents"),
  Generate team list (was "Team list PDF"), Archive and Remove team. No Edit: each Pokémon card
  opens it in the Team Builder.
- **My Teams**: a team's ⋯ has Duplicate on every screen and no longer has Edit — the row opens
  the team.

## 0.3.23 — 2026-11-16

### Fixed

- Metagame → Top teams: a long event title ran into the "Winner" label; it wraps to two lines now.
  Short names also drop "Pokémon VG" from a title typed by hand ("Buenos Aires SPE").

## 0.3.22 — 2026-11-16

### Added

- **Admin → Meta events: Rename** an event (a hand-uploaded file may title it just "Buenos
  Aires"). The metagame job publishes the new title on its next run; "Use the original" undoes it.
- **Meta matchups (preview)**: a team page tab listing the metagame's most common teams and
  Pokémon combinations your team is strong or weak against, from the calcs — with their Pokémon that
  knock out yours (and whether you answer them), yours that knock out theirs, and how teams like
  yours did against that archetype in real games. Behind the `teamArchetype` flag, always shown to
  the admin.

### Fixed

- Pokémon from hand-uploaded events whose file writes forms in parentheses ("Basculegion (Male)",
  "Floette (Eternal Flower)", "Sinistcha (Unremarkable Form)", …) showed no sprite and were counted
  apart from the same Pokémon at other events. They're read like the bracketed names now, and the
  metagame job renames already-saved events and rebuilds the summary by itself.

## 0.3.21 — 2026-11-16

### Added

- **Archetype sample teams** on Admin → Archetypes: add teams you know belong to an archetype
  (a paste or a PokéPaste link); each is checked live against the definitions — ✓ main archetype,
  ≈ only as a tag, ✗ no match with the conditions it missed. Optional; classification doesn't use
  them.
- **Admin → Archetypes** (`/admin/archetypes`, read-only): every archetype and role as it's defined
  today, in plain English (what it needs, what it can't have, what boosts it, its tempo and
  priority), each archetype with its tournament numbers for the chosen regulation, and a check that
  the definitions are valid.

## 0.3.20 — 2026-11-15

### Added

- **Team archetype: tournament results (preview)**: the archetype badge's panel now shows how
  teams like yours did in the regulation's official tournaments (teams, win rate, top cuts) and the
  archetypes they struggled with or beat, from the metagame job's archetype data. Teams with a
  rare exact label are compared with every team of their main archetype.

## 0.3.19 — 2026-11-15

### Changed

- **My Teams on phones**: a team's Duplicate moved into its ⋯ menu (the copy icon sat out of line
  beside it), and the folder chips became one dropdown (All teams, each folder, No folder, Archived,
  - New folder), the same kind as the regulation filter. Desktop is unchanged.

## 0.3.18 — 2026-11-15

### Added

- **Archetype data in the metagame job**: each run also classifies the tournament teams and
  publishes, per regulation, how many teams play each archetype (with win rate, top cuts and the
  trend by event) and how archetypes do against each other (`meta/{regulationId}/archetypes/summary`)
  — counts only, never a team. It rebuilds by itself when the archetype definitions change.
- **Team archetype (preview)** on the team page's Overview: what the team is, as people say it
  ("Sun + Tailwind", "Trick Room + Hard setup", "Double weather"), with its tempo color, the game
  plan, and the other engines it has. It's detected from the team sheet by a new archetype engine
  (`src/lib/archetypes/`, [docs/archetypes.md](./docs/archetypes.md)). Behind the
  `teamArchetype` flag: off for everyone until it's switched on in Admin → Features, always shown
  to the admin.
- **App language follows your browser** until you pick one: a browser set to Spanish (any region)
  opens the app in Spanish, anything else in English. Picking a language in the menu still saves it
  and takes precedence.

### Changed

- **My Teams** with no teams yet shows just the "No teams yet" empty state, full width — the folder
  panel (and the phone folder chips) and the toolbar above it appear once there's a team.

### Removed

- The header's **Add your team** button (shown before you had any team) — teams are added from
  My Teams.

## 0.3.17 — 2026-11-14

### Added

- **Team list PDF** on a team's Overview: fills in the official Play! Pokémon Video Game Team List
  with the team and downloads it — the page for opponents (the default), the one for tournament
  staff (with Player ID, date of birth and each Pokémon's Level 50 stats), or both. Filled in the
  browser; your details come from your player profile, never saved with the team.
- **Player profile** (/profile, in the account menu): your player name, trainer name, Switch
  profile, age division, Player ID, date of birth and Support ID, filled in on the team list PDF.
  Saved to your account where only you can read it (and kept on the device when signed out).

### Fixed

- Exported teams write the nature capitalized ("Adamant Nature", not "adamant Nature") when it
  was picked in the Pokémon editor, so the paste imports cleanly into Showdown.

## 0.3.16 — 2026-11-14

### Added

- Admin: a **Meta events** page (/admin/meta-events) listing each regulation's official events,
  each one's most used Pokémon, and an Exclude / Include switch. The metagame job leaves excluded
  events out of every number and rebuilds the summary on its next run (or a manual one). The same
  page adds an event by hand from its pokedata.ovh files (read in the browser, only anonymous
  teams uploaded) and starts the metagame job with **Run now**, showing its latest run.

## 0.3.15 — 2026-11-14

### Added

- Speed Tiers: a "My team" view for beginners — base Speed in bands of 10, fastest first, your
  Pokémon (badged with their actual Speed; Megas as their Mega) among the others in their band,
  a divider between base Speeds. The most used in the regulation's tournaments show ("+N" for the
  rest, "Show less" to fold back); add any other with "Add a Pokémon…", saved with the team.
- Team page: a **Speed** tab with the same table for that team (no team picker), between Threats
  and Calcs.
- Sharing: **Speed** is a new section to share (closed team sheet only, like Calcs) — the shared
  page gets a read-only Speed tab, with the Pokémon you added.
- Speed Tiers: each view (Ranking, By Pokémon, My team) opens with a "How to read this table"
  banner; its ✕ hides it for good on that device, the "?" beside the search brings it back. My
  team's legend sits behind the ⓘ in the table header.
- Team Builder: reorder a team's Pokémon — drag a tile along the row, Alt+← / → from the keyboard,
  or the ‹ › buttons on phones. Combinations, per-Pokémon notes, matchup plans (yours, prep
  groups', and a collaborative team's shared ones) and logged games keep pointing at the same
  Pokémon.
- Team page: ← / → switch between its tabs (Overview, Strategy, Coverage…), outside text fields and
  dialogs.

### Changed

- Speed Tiers on phones: the views are one button opening a sheet (like the team page's sections)
  instead of wrapping pills, and My team's team picker is full width.
- My Teams: the Active / Archived chips are gone — Archived is now the last entry of the Folders
  panel (once you have archived teams), and All teams, each folder and No folder show active teams.
  Drop a team on Archived to archive it.
- A collaborative team's matchups are managed on its own Matchups tab (add opponents, plan,
  add from another list), and its group no longer shows up as a prep group in the Matchup Planner
  or other group pickers.

## 0.3.14 — 2026-11-11

### Added

- My Teams folders: create, rename, reorder and delete folders, and file each team with "Move to
  folder" or by dragging it onto a folder. A Folders panel beside the list (chips on phones) shows
  all teams, a folder's, or those in none. A team created inside a folder goes there. Folders are
  yours alone (also for collaborative teams) and sync to your account.

### Changed

- My Teams rows show just Duplicate and a ⋯ menu (Edit team, Move to folder, Archive, Remove team) —
  on phones too, where Archive and Remove were only on the team's page.

## 0.3.13 — 2026-11-11

### Changed

- A team's page: Edit, Copy team and Add to opponents only show on the Overview tab.

## 0.3.12 — 2026-11-11

### Added

- Collaborative teams: "Collaborate" on a Team Report makes the team shared with friends you
  invite by link. Everyone can edit its roster, notes, combinations, calcs and matchup plans (one
  shared plan per matchup) and sees changes live. It can bring your prepped matchups along. The
  owner can remove members or stop collaborating (keeping the team and its matchups); members can
  keep a copy or leave. Needs the latest `firestore.rules` deployed.
- Collaborative teams have an Activity drawer (from the right, over the Team Report): who edited
  the team, its combinations, calcs and plans, and who joined or left, kept 30 days.

### Changed

- A team's page: the "Team report" tab is now "Overview". Edit, Copy team and Add to opponents
  sit together at the top right (Edit as a button instead of a pencil icon), and clicking a
  Pokémon's card opens it in the Team Builder.
- Team Builder: the Stats box beside the moves also shows each final stat.
- Speed changed by a held item (Choice Scarf, Iron Ball) shows the stat screen's value marked *;
  clicking it switches to the in-battle Speed (with the item's icon) and back — on the Overview's
  cards, the Team Builder's Stats box and its Stat Points table (which showed only the in-battle
  value before).

### Fixed

- Damage Calculator: a long damage line (e.g. with recoil) no longer squeezes the move's name
  away — the damage text is cut short with "…" first, and the name always shows.

## 0.3.11 — 2026-11-11

### Added

- Full share: the Share dialog can also share a team's **Strategy** (notes and combinations),
  **Calcs** and **Matchups** (every opponent you've prepped for it, with your plans and notes). The
  link stays live — it follows your edits to the team and its matchups. The shared report gets a tab
  for each, and each matchup opens a read-only matchup page. "Add everything to my teams" copies the
  team with what was shared, and its matchups into your opponents. Only with a closed team sheet —
  they'd give away the spreads an open sheet hides. Needs the latest `firestore.rules` deployed.

## 0.3.10 — 2026-11-10

### Added

- Shared team links get their own preview (WhatsApp, Discord, X…): the team's name, creator and
  its six sprites instead of the site's generic card, with the roster in the description. A link
  that isn't shared anymore falls back to the site's preview.

## 0.3.9 — 2026-11-10

### Added

- Team Report: under the cards, "Copy team" (Showdown export text), "Add to my teams" (only on
  someone else's team) and "Add to opponents" — on your own report and on a shared team link. Each
  card also has a copy button for that one Pokémon. On an open team sheet the export leaves out EVs
  and Nature, since the shared copy doesn't have them; adding the same team twice says where it
  already is instead of making a duplicate.

## 0.3.8 — 2026-11-10

### Added

- Damage Calculator: "Load Team" on the Attacker side lists your own teams (with search and a
  preview of each), so you can switch which of your teams you're calculating with in one tap.
  The team you pick also becomes your active team. Switching teams in the header now updates the
  Attacker side too, instead of only on the first visit.

## 0.3.7 — 2026-11-06

### Changed

- The home page arrives with the metagame already on it: rendered on the server (refreshed
  hourly) instead of loading in the browser — faster on a first visit, and readable by search
  engines. Links to a view (`?view=`, `?pokemon=`…) work as before.
- Speed Tiers: the search box says it takes a Speed too ("Pokémon or Speed, e.g. 150"), and is
  wider so the hint isn't cut off.
- Speed Tiers: the views are named for what they show — **By Pokémon** (was Table: a row per
  Pokémon, its Speeds in columns) and **Ranking** (was Tiers: every Speed in order). The grouping
  buttons' tips now read "Group equal Speeds" and "One row each", so "By Pokémon" means one thing.
- Speed Tiers opens on Ranking, now the first view — the speed tier list itself, where a typed
  Speed checks every Speed; By Pokémon comes second.

## 0.3.6 — 2026-11-06

### Changed

- The browser tab icon (and the home-screen icon on phones) is the VGC Box logo, on a dark tile
  so its white swirl shows on light tabs too, in place of the default Next.js icon.
- The Metagame is the home page (`/`; `/metagame` still works, and the logo goes home), with a
  short intro and links to the Team Builder, Damage Calculator, Team Library and Matchup Planner.
  Proper page title and description for search and link previews.
- Metagame: the view is in the URL — the regulation, events, tab, search and an open Pokémon — so
  a link shares it, and Back closes a Pokémon's details.
- Metagame: clearer numbers — the cards say what their percentages cover ("% of teams · last 4
  events"), the details show a caption under each figure ("At Gdansk", "Puebla: 23%", "3,300
  rounds"), and the summary says how fresh it is ("through Gdansk (Oct 31) · updated Nov 4 · new
  data every Monday").
- Metagame on phones: the top 20 as compact two-column rows, and the view tabs on one scrolling
  line.
- Metagame: Top teams shows each event on one row, its winner and runner-up side by side.
- Metagame details: copy a common set as a paste (with the admin's spread when there is one),
  open a teammate's details, and find the Pokémon's teams in the Team Library (`?q=` now prefills
  its search). A winning team can be added to My Teams.
- What VGC Box is, said the same way everywhere: "The Pokémon VGC prep toolkit". The home intro
  introduces the whole site as a welcome banner in Hisuian Zoroark's colors (light purple; a red tint in dark mode) with the logo and, on wide screens, the tools in a 2×2 grid beside the text — with a ✕ that closes it for good on that device (it never flashes
  back on load) — and the README is rewritten.
- SEO: every page has its own title ("Damage Calculator · VGC Box") and search description, a
  canonical address, and a link-preview image (the logo, the tagline and the tools) for Discord, X
  and the like. A sitemap and robots.txt list the public pages; someone's own teams, tournaments,
  shared reports and the admin pages are titled but kept out of search. The home page describes
  the site to search engines (schema.org).

## 0.3.5 — 2026-11-06

### Changed

- Team Library on phones: each team is just its roster and the favorite star; tapping it opens
  the rest — the title, owner · placing · event with the EVs badge, the same-team toggle, the
  rental code and links, and the add button under the star.

## 0.3.4 — 2026-11-05

### Changed

- Roles: no hard-coded owner any more — the site's first admin is a normal `roles/{uid}` doc,
  set with `npm run set-role -- <email> admin` (or in the Firebase console), and
  `NEXT_PUBLIC_ADMIN_UID` is gone. Needs the updated `firestore.rules` published.
- Profiles keep the email from the Google sign-in when Firebase stores it only there, and
  `npm run set-role` finds such accounts too and reports what actually failed (e.g. missing
  credentials) instead of "no account".

## 0.3.3 — 2026-11-05

### Added

- Roles: moderators and admins instead of one hard-coded admin. Moderators keep meta sets, public
  calc sets, seasons and learnsets, and see preview sections; admins also manage feature flags and
  roles. `/admin/users` lists the staff and adds people by email (anyone who has signed in once).
  Needs the updated `firestore.rules` published.

## 0.3.2 — 2026-11-05

### Fixed

- Team Report cards: the nature now shows by name under the ability, and Speed shows the stat as
  it is (not boosted by a held Choice Scarf or halved by an Iron Ball) — a `*` before it marks it, and
  hovering shows the Speed with the item.
- Team Report cards: the values (ability, nature, moves, Stat Points) are bold and the final stats darker,
  the labels stay regular; a nature pasted in lowercase ("timid") shows capitalized.

## 0.3.1 — 2026-11-05

### Added

- Team Library (`/team-library`, behind its own feature flag, off until turned on in
  /admin/features): the VGCPastes Repository's shared teams for each regulation (about 2,700),
  searchable by Pokémon, item, creator or event — every word has to match ("incineroar sitrus") —
  with filters for teams with Stat Points or with the owner's own EVs. Columns for the team, its owner (with the creator's name), its results (placing and event), its EVs (the owner's, extracted by VGCPastes, or none), its Pokepaste, and
  its rental code, source and report. Teams can be starred (a Favorites filter; synced to your
  account when signed in) and added to My Teams in one click — read from the team's Pokepaste,
  with its creator, link and rental code kept. Nothing is re-hosted, and the page credits
  VGCPastes and each creator. Read from the public sheet on the server, refreshed daily, in the
  sheet's order (newest first). Teams with the same six Pokémon and items (usually different
  players' takes on one team) are grouped: the newest shows, the rest fold under it ("3 more with
  the same Pokémon and items").
- Metagame: the search now works on the Overview too. Type a Pokémon (e.g. "incineroar") and the
  top 20 stay but highlight it (the rest dimmed), matching Pokémon outside the top 20 show below
  with their rank, and Winning teams and the cores show only those that include it (with its sprite
  ringed and each core keeping its overall rank).
- Metagame: search by type too — a type's full name ("fairy", or "hada" in Spanish) finds every
  Pokémon of that type, on every tab (Megas by their Mega form's types).
- Metagame Overview: each Pokémon card shows how its usage moved at the event in view against the
  one before (▲3 green, ▼5 red, in points; hover for both numbers) — the newest event in "Last 4
  events", or the picked one — with a line under "Top 20 Pokémon" saying which two events.
- Admin: a Meta sets page (`/admin/meta-sets`) to set the common spread (nature and Stat Points)
  of the metagame's top 40 Pokémon, for all their sets or one item's set. The team analysis
  (Threats, speed control) calcs with these instead of spreads estimated from the nature and item.
  Each spread can be shared as a public Damage Calculator set (the whole meta set: item, ability,
  moves, nature, Stat Points), or taken from an existing public set of that Pokémon — linked, so
  later saves update that set too.

### Changed

- Metagame Overview: Common cores is one card with Pairs / Trios / Quads pills instead of three
  columns, showing the top 10 of the picked size in two columns (#1–5, then #6–10).
- Metagame Overview: Winning teams became **Top teams**, one card with Winners / Most used pills:
  each event's winner and runner-up in a list (event, placing, record, date, the six with their
  items), or the 10 most-used full teams with usage and best finish ("See all" → the Teams tab).

## 0.3.0 — 2026-11-04

### Added

- Team page: a **Threats** tab (**preview, hidden**: behind the new `teamThreats` feature flag, off
  by default and visible only to the admin until it's switched on in /admin/features) — what the
  metagame brings against your team, answer first:
  - **Your team**: its style (balance, Trick Room, weather, setup or hyper offense, plus Tailwind,
    a Trick Room mode, setup options or a terrain it also has) and each Pokémon's job: offensive
    pressure (how many of the 20 most common sets it OHKOs), support (Fake Out, redirection, speed
    control, Intimidate, …), revenge killers (how many it KOs before they move) and setup — and
    any with no clear job.
  - **In short**: the biggest threats, what nothing on your team answers, what's faster than your
    whole team (and whether your Tailwind fixes it), how you stand against Trick Room and
    Tailwind, and sets that can't work as built (a Terrain Seed nobody sets the terrain for, a
    Choice item with Protect, an Assault Vest with a status move).
  - **Threats**: one row per Pokémon — whom it OHKOs (red) and who answers it (green). Its common
    sets are pills (Choice Scarf, Life Orb, …). Open a row for the set and both best hits against
    each of your Pokémon. Switch between as built, your Tailwind, their Tailwind and Trick Room.
  - **Speed control**: against their Trick Room and their Tailwind — how many of your Pokémon
    the common threats would then move first against, the common setters, and your ways to stop
    it or play through it (Taunt, Imprison, your own Trick Room or Tailwind, speed drops,
    priority, Choice Scarf, Fake Out, a KO on the setter). Fake Out doesn't count against setters
    it can't hit (Farigiraf's Armor Tail, Indeedee's Psychic Terrain).
  - **Roles**: speed control, Trick Room, Fake Out, redirection, Intimidate, weather, terrain,
    spread damage, Protect.

  Opponents' spreads are estimated; so are yours without Stat Points.

- Team Builder: a **Calculator** in the same panel (its own button, or the panel's Analysis /
  Calculator switch). Your side is the Pokémon open in the builder — edit its Stat Points,
  nature, item or moves there and the calcs follow at once — and the panel holds one opponent
  (the Damage Calculator's own editor and saved sets), the field and side conditions. Both
  sides' moves are calced as on the calculator page, and **Save** files a calc on the team's
  Calcs tab under your Pokémon. Same preview flag.
- Team Builder: an **Analyze** button beside Import / Export opens the same analysis in a panel
  beside the builder — it makes room instead of covering it, so you can edit and watch the
  analysis update at once (full screen on phones, where it's a chart icon beside Import / Export). Same
  preview flag.

- Metagame: **Winning teams** on the Overview — the winner and runner-up of each event in view
  (sprites, held items, record), each opening its open team sheet with a **Copy team** paste. The
  metagame job now saves each event's top two (team and record only, never the player); the section
  appears once the job has run with "rebuild".

### Changed

- Metagame: the events are now one select ("Last 4 events" by default, then each event, newest
  first, with its date) instead of a row of buttons that grew every week; "Whole regulation" is
  gone (it only shows when a regulation has no recent-events slice).
- Metagame: the view chips (Overview, Pokémon, Megas, Cores, Teams) sit on the same row as the
  events select, with the "based on" line under them.

## 0.2.11 — 2026-10-31

### Added

- Team Builder: search Pokémon **by move** — typing a move's name in the Pokémon field ("trick
  room") offers it as a "learns" filter, keeping only the Pokémon that learn it (Megas by their
  base form, the admin's learnset corrections included). Stacks with type, ability and other move
  filters.

### Changed

- Team Builder: clicking a Pokémon in the team row, or the "+" tile, puts the cursor in its
  Pokémon field, so you can start typing right away. Typing while on the row (after moving along
  it with the arrow keys) or right after the page opens goes there too (desktop).
- My Teams: **Create team** opens the Team Builder instead of the paste dialog, in the regulation
  the list is showing (a whole team can still be pasted there, with Import / Export).
- Team report: every Pokémon card shows the full stats table (Stat Points, nature and final stats),
  even before it has any Stat Points.

## 0.2.10 — 2026-10-30

### Added

- Metagame page: an **Overview** tab (the default) — the top 20 Pokémon as cards, then the five
  most common 2-, 3- and 4-Pokémon cores (with "See all" opening the Cores tab). Tap a Pokémon for
  a dialog with all its numbers, usage by event, sets, items, moves and teammates; tap a core for
  its teams, usage, top 32 and win rate, and its Pokémon, each opening its own details.

### Changed

- Metagame page: usage bars show the share of teams (47% fills 47% of the bar), not usage
  relative to the most-used Pokémon, which always showed a full bar for #1.

### Fixed

- Dialogs taller than the window (on desktop) scroll from their top instead of being cut off above
  it.

## 0.2.9 — 2026-10-30

### Added

- **Metagame page** (nav: Metagame): what official tournaments are bringing in a regulation —
  every Pokémon's usage, its usage in the top 32 (▲▼ when it's more or less common at the top),
  and the win rate of teams that brought it; tap one for its common sets, items, abilities, moves
  and teammates. From official tournament team lists (pokedata.ovh, from RK9), with the events it
  covers listed. Behind a new `metagame` section switch in /admin/features (on by default).
- Metagame page: **"Last 4 events"** (the default) or **"Whole regulation"** — the metagame moves,
  so the early weeks of a regulation don't weigh on what's being played now; a **Latest** column
  (usage at the newest event, ▲▼ against the one before); sorting by usage, top 32, win rate, or
  what's rising or falling at the latest event; and each Pokémon's **usage by event** as a small
  chart. (Needs the metagame job to rebuild its summary — older summaries show no trend.)
- Metagame page: **Megas apart** — Mega Garchomp Z is its own entry next to Garchomp (a Pokémon
  holding its own Mega Stone), named "Mega Garchomp Z"; tabs for **Pokémon**, **Megas** (only the
  Mega forms), **Cores** (most common pairs, trios and quads on the same team) and **Teams** (the
  most common full teams, with their best finish); and a chip for **each tournament**, to see one
  event's data on its own.
- The app reads the metagame summary (official tournaments: usage, win rates, sets, teammates),
  cached on the device and refreshed once per session. The Coverage tab notes which data it has
  ("Metagame: 4 official tournaments, 1,740 teams · updated Oct 30 · via pokedata.ovh").

## 0.2.8 — 2026-10-30

### Fixed

- Behind the scenes: the metagame summary keeps its list of tournaments (it was being replaced by
  their count).

## 0.2.7 — 2026-10-30

### Fixed

- Behind the scenes: the metagame job gives up on a download after a minute (that event is retried
  next run) and exits as soon as it's done; its time limit is 30 minutes instead of 15.

## 0.2.6 — 2026-10-30

### Fixed

- Behind the scenes: the metagame job matches each player's team to their result by name rather
  than by a placing that can be out of date, retries an event that doesn't match properly instead
  of saving it empty, and never publishes an empty summary.

## 0.2.5 — 2026-10-30

### Fixed

- Behind the scenes: the metagame job now reads the official tournament list correctly (its first
  dry run found no events), and double-checks each event before using it.

## 0.2.4 — 2026-10-30

### Added

- Behind the scenes: a weekly job that gathers official tournament results (Regionals and other
  official events, every Masters team) into a metagame summary per regulation, for the features
  that will use it next. Nothing in the app changes yet.

## 0.2.3 — 2026-10-30

### Added

- **Coverage tab** on the team page: what the team is weak to and what it can hit, answer first.
  "Watch out" lists the weak spots (types more of the team is weak to than resists, or 3+ are weak)
  with the sprites of who's hit and who covers it; "Can't hit super effectively" lists the gaps
  and who has the best (neutral) hit. Then every type as a tile with a red/green tally — tap one for
  its breakdown — for Defense or Offense, and the full type × member table, collapsed. Counts dual
  types, abilities (Levitate, Water Absorb, Thick Fat, …), Mega forms and Air Balloon; Weather Ball
  follows the team's weather setter, and Freeze-Dry, Flying Press and Scrappy are handled.

## 0.2.2 — 2026-10-30

### Added

- My Teams: **Duplicate** on a team row saves a copy named "<team> (copy)" — same roster,
  notes, combinations and calcs, at the top of the Active tab (unshared, even if the original is).

### Changed

- My Teams has one **Create team** button instead of "Build a team" and "Add team" — it opens the
  paste dialog, which links to the Team Builder for building Pokémon by Pokémon.
- My Teams on desktop: one toolbar under the title — the Active/Archived tabs on the left, the
  search bar and Create team on the right — instead of Create team beside the title and the
  search bar on a full-width row of its own.
- My Teams rows show their actions — Edit (opens the Team Builder), Duplicate, Archive (or
  Unarchive), Remove — as icon buttons stacked down the right edge, instead of behind a ⋯ menu;
  the row's › arrow is gone. On phones the rows keep just Edit and Duplicate, as bigger tap
  targets; Archive and Remove move to a ⋯ menu beside Share and Edit on the team's page.
- The header's team switcher says "Create team" too (was "Add a team").
- Team page's Strategy tab on phones: each combination's Leads and Back sit side by side instead of
  one above the other.
- Matchup page (your team vs. an opponent), below wide-desktop width: chips switch between "Plans"
  and "Their team" instead of both stacked on one long page.
- Matchup page, Their team: a Pokémon's note is an "Add a note" link until it has text, then a box
  that grows with it (up to about twice as tall as before) — instead of an empty box on every
  Pokémon.
- Team page's Calcs tab on phones: each Pokémon's header is a slim row (small sprite, name, types,
  item, Mega) instead of a tall sprite block, leaving more of the screen for its calcs.
- Team page's Strategy tab, below desktop width: chips switch between "Common combinations" and
  "Weaknesses & watch-outs" instead of one long page with both stacked.
- Every dropdown opens the app's own list instead of the browser's native one — on iPhones that
  was a tiny menu floating at the top of the screen. Covers the regulation pickers (My Teams,
  Matchup Planner, Tournaments, Speed Tiers, Team Builder, new prep group), the calculator's stat
  stages and move hit/effect counts, Speed Tiers' team pickers, the import review's choices and
  the new-tournament team. Options are full-height tap targets on phones.

## 0.2.1 — 2026-10-29

### Changed

- **The Team Builder is open to everyone**: its `teamBuilder` feature flag is gone, so "Build a
  team" (My Teams and the Add team dialog) and "Edit Pokémon" (the team page) always show. It's
  part of My Teams now — `/team-builder` follows the My Teams switch in /admin/features.
- Team page: the title card is gone — the header reads "‹ My Teams / team name", with Share and
  Edit after the tabs (on phones, beside the breadcrumb). Edit opens the Team Builder instead of
  the old edit form; the report's creator, links and overview are no longer shown but stay saved.
- Team page on phones: the section tabs are one button showing the current section ("Team
  report ⌄"), opening a bottom sheet to switch between them, instead of pills wrapping onto two
  rows.

## 0.2.0 — 2026-10-29

0.2 is about making the existing features better and more stable rather than adding new ones —
starting with the experience on a phone.

### Added

- Showdown's colored base-stat bars in the Team Builder: red for the lowest stats through yellow
  to green and teal for the highest, beside each base stat in the stats area and in the stats
  summary. Both are drawn on a 20–200 scale (98% of base stats fall in 20–160), so they read as
  the stat's quality; the Stat Points are the number beside them.
- Nature in the Stat Points boxes, as in Showdown: the raised stat shows `+20` (red) and the
  lowered one `-0` (blue), and typing `+` or `-` in a box sets the nature (Adamant, then `+` on
  Speed → Jolly; raising the lowered stat swaps them; from a neutral nature the weaker attacking
  stat is the one lowered). Deleting the sign makes it neutral; typing a new number keeps it.
  Works in the Team Builder's stats and the damage calculator; the builder shows a tip under them.
- Tab in the Stat Points goes straight from box to box, skipping the sliders (↑/↓ in a box
  still nudges it a point).
- Tab moves through the keyboard flow exactly like Enter, in the Team Builder and the damage
  calculator: with something typed it picks the highlighted result and moves on, untouched it
  keeps the value and moves on, and the last move goes straight into the first Stat Points box.
  Shift+Tab still goes back as usual.
- Team Builder: ← / → switch Pokémon from anywhere outside a text field, not only on the
  Pokémon row.
- Team Builder (still behind its feature flag): "Build a team" on My Teams opens `/team-builder`
  to put a team together Pokémon by Pokémon, laid out like Pokémon Showdown's: a compact form
  (the Pokémon, its moves, its stats) over one results area that lists whatever field you're in —
  its current pick on top, then Mega Stones/Items or Abilities/Hidden Ability — or the Stat Points
  table. Type to filter, ↑ / ↓ and Enter to pick and go on to the next field; ← / → switch
  Pokémon. Holding a Mega Stone, you still pick the base form's ability (the one that's exported)
  and the list says which ability it gets after Mega Evolving; a "Mega" toggle shows the sprite,
  types and stats either way, and an ability the base form can't have is marked Illegal. Typing a
  type's name ("electric") offers it as a filter for Pokémon and moves (a category, like
  "special", for moves); filters stack, and Backspace in the empty field removes the last one.
  A "Sort:" bar sorts moves by name, type, category, power, accuracy or PP, and Pokémon by name,
  type, any base stat or BST — click again to reverse. From tablet width up the two lists are
  columns under that bar, like Showdown's: sprite, name, types, abilities, base stats and BST; or
  name, type, category, power, accuracy, PP and effect. Mega forms have rows of their own in the
  Pokémon list (picking one gives the Pokémon its Mega Stone, keeping the rest of the set when it's
  the same Pokémon), and a Pokémon is found by its abilities too — typing one also offers it as a
  filter. The move list shows only the moves the Pokémon learns (from Showdown's learnsets, any
  generation, pre-evolutions included — Pokémon Champions' own movepools aren't available), with
  "Show all moves" to see the rest; a saved move it can't learn is marked Illegal. The admin can
  correct any Pokémon's moves at `/admin/learnsets` (add the ones it misses, remove the ones it
  doesn't learn in Champions); the corrections apply for everyone right away. Pick the regulation
  (its Pokémon and items are offered, and anything not legal there is flagged), name the team,
  import or export the whole team, copy or paste one Pokémon (also Ctrl/⌘+C and Ctrl/⌘+V), and
  remove one: plans, combinations and logged games keep pointing at the same Pokémon. The team
  is saved with its first Pokémon; a saved team's "Edit Pokémon" link (on its Team Report)
  opens it again. In English and Spanish.
- Flexible last pick: your Back 2 can be "A or B" — turn on "A or B" in its picker and choose
  two; the tile splits corner to corner with one in each half (on the Matchup Planner, the matchup page and the Team Report's
  combinations and Matchups tab). An empty Back 2 with the other three picked shows "+1": any of
  the rest fits. On the matchup page, hovering it shows both Pokémon's calcs.
- "Add from another list…" in the Matchup Planner's ⋮ menu: copy several teams at once into the
  open list, from your opponents or another prep group of the same regulation (and back), with
  your picks and notes. Teams already in the list are marked "Already here"; a variant copied with
  its main stays its variant.
- Matchups can have several plans (Plan A, B, C…) on the matchup page. Each plan has what you
  expect them to bring (their lead and back, picked from their roster), your lead and back against
  it, and a game plan in rich text (bold, italic, bullets). Add plans, reorder them with the
  arrows (the first is Plan A) or remove them. On the Matchup Planner, a "+N plans" pill (beside
  the "Plan A" badge on the game plan) opens Plans B, C… as more rows of the card — your lead/back and game plan in the
  same columns as Plan A, editable there too; the opponent's expected picks are set on the matchup
  page and show on the card after each plan's badge ("vs Garchomp - Farigiraf & Charizard -
  Venusaur": lead & back); on phones, tap the badge to see them. "Add plan" is in the card's ⋮ menu. The card's game plan is rich text as well (the toolbar
  shows while you type; older notes carry over).
- The matchup page is back: open an opponent's name (or the new page icon) on a Matchup Planner card
  to see your plan, what they do, their team with notes per Pokémon, and your calcs against them.
  It now works for prep-group opponents too (your private plan for them), returns to the planner
  when opened from it, and is translated. On wide screens it splits in two: your plans on the left,
  their team on the right in three tabs — Preview (a compact team sheet: a 2×3 grid with
  item, ability, nature and moves, and a note per Pokémon under its moves), Notes (what they
  do) and Calcs (your team's calcs against them). Each plan's game plan sits beside its picks
  (below them on phones), and the tags sit at the right of the title. Hovering a picked Pokémon
  shows its calcs against the other side's picks (or their whole team while there are none),
  offensive and defensive side by side, grouped by the other Pokémon in pick order with the highest
  damage first, matching each Pokémon's form (Mega Garchomp Z's calcs only when its Mega is on, and the other way around), plus the Mega toggle (desktop; on phones the Calcs tab has them). The Team Report's Matchups tab is back as well, and now lists every opponent you've prepped for
  the team (picks, a game plan or notes), from your own list and your prep groups. The same team
  in several lists is one row. Rows look like Matchup Planner
  cards (their roster, your lead/back, the start of the game plan); on phones a compact card
  instead: their roster, how many plans and calcs, a marker when there are scouting notes, and the
  tags. A search box filters it by name, Pokémon, item or tag (matching Pokémon
  are highlighted, as on the planner). The tab is translated.
- Footer: "Enjoying this project?" with a Buy me a coffee button (buymeacoffee.com/thomasnrggo, opens
  in a new tab), on the same line as the credit (wrapping under it on phones).

### Changed

- Damage Calculator: the move menus list only the moves that Pokémon learns, like the Team
  Builder (the move already in the slot stays), with a last "Show all moves" row to see every
  move and switch back. Pokémon the move data doesn't cover still list every move.

- Team Report, Strategy tab: common combinations look like the matchup page's plans — a card each
  ("Combination 1", 2…) with your leads and back beside rich-text notes (bold, italic, lists;
  older notes carry over), arrows to reorder and an "Add combination" button under the list. The team's notes beside them
  are now "Weaknesses & watch-outs", titled like the combinations instead of sitting in a card.
- Saved calcs (the Team Report's Calcs tab, the matchup page and its hover cards) read like the
  Damage Calculator's result: the whole Showdown line, with the % range and KO chance in bold.
- Phones: pages use narrower side margins (12px, like the Damage Calculator) for more room; from
  tablet width up nothing changes.
- Prep-group opponents on the Matchup Planner no longer show "added by …" after their name.
- Sliders (Stat Points and current HP, in the calculator and the Team Builder) are green: a light
  track filled in green up to the value, with a round green knob, the same in every browser and
  in both themes.
- Damage Calculator on wide screens: the Field panel between the two Pokémon has a slightly darker
  background (its unpressed options stay white), so the middle of the page has some contrast. The
  right side's conditions label is right-aligned, mirroring the left.
- Damage Calculator: Fairy Aura turns on by itself when Mega Floette comes onto either side (picked,
  switched to in the roster, loaded with a team, or Mega toggled on), like weather abilities set
  the weather. Turning Mega off clears it again unless the other side's Pokémon has Fairy Aura too;
  it can still be switched off by hand.
- Damage Calculator on wide screens: smaller "X vs Y" sprites at the top of the result card (48px,
  down from 80px).
- The calculator's menu link reads "Damage Calculator" ("Calculadora de daño") instead of "Damage
  Calc".
- Damage Calculator on desktop: a set can be filled in from the keyboard alone. The item, ability,
  nature and move lists take the arrow keys (starting on the current pick) and Enter picks the
  highlighted row; Escape closes a list and Tab moves on with it closed. Picking with Enter moves
  the focus to the next field and opens its list, in the order Pokémon → item → ability → the six
  Stat Points boxes (Enter steps through them; typing replaces the number) → nature → moves 1–4.
  Picking with the mouse doesn't move the focus.
- Damage Calculator's Load Team: a search box (by Pokémon, item, tag or team name, every word has to
  match, like the Opponents list) and a small preview of each team's Pokémon with their items on
  the same line as its name, instead of just the name and "6 Pokémon". It can list your own opponents
  or any of your prep groups', starting on whichever the Matchup Planner last showed, and teams whose
  paste had no Stat Points are flagged under their name ("No Stat Points: loads as 0 in every
  stat", or how many of the six are missing them).
- Damage Calculator: import is split into Import Pokémon (adds one to the side's roster) and Import
  Team (replaces it), and the import/export dialogs and toasts no longer name the side ("Export
  Team", not "Export Attacker Team"). On phones the row of links is one "Import & export" button
  that opens a bottom sheet, and the dialogs open full screen with the text box filling the space
  (the keyboard no longer pops up over the import box before you paste). On wider screens the
  row is Load Team on the left (when there are saved opponents) and "Import" (one Pokémon) and
  "Export" (the current set) on the right, with Import Team and Export Team in a "⋯" menu.
- Damage Calculator: the result card is highlighted in soft amber once there's a calc (a faint warm
  tint in dark mode), so the line you came for stands out from the panels around it. In the line,
  the percentage and the KO chance are bold instead of the HP range, and the percentage never
  breaks across lines. The copy/save buttons moved down beside the damage rolls (now just the rolls in
  parentheses, like Showdown's calc), so the calc line uses the card's full width.
- Damage Calculator: the picker sheets and field labels name the Pokémon instead of the side
  ("Garchomp move 4", "Garchomp item" rather than "Defender move 4"), since either side can be the
  attacker.
- Site header on phones and tablets: the header row is just the logo and the menu button. The menu
  opens as its own full screen under the header (the page's sticky bars no longer show through and
  the page behind it doesn't scroll): your account at the top, then the pages, then Language (a
  sub-screen for the app and Pokémon-name languages), a Dark mode switch and Sign out at the
  bottom. Wide screens are unchanged.
- Damage Calculator on phones: the Pokémon/set, item, ability, nature and move pickers open as a
  full-screen search sheet sized to the space above the keyboard, with larger rows and the current
  pick checked, instead of a dropdown the keyboard covered. Short lists (abilities, natures) open
  without raising the keyboard. Saved sets' rename/delete buttons are always visible on touch
  screens.
- Damage Calculator on phones and tablets: the pinned bar at the top is one row — each side's
  Pokémon as a square sprite button (no name) with a wide Field button between them — and one line under it showing what's set under
  each button: the first modifier and a "+N" for the rest, so the bar stays the same height however
  many are on. Tapping that line opens the field setup too.
- Damage Calculator on phones and tablets: the move list has a switch with both Pokémon's sprites,
  so you can see the other side's moves (and pick one to calc) without leaving the Pokémon you're
  editing. The side tabs at the top still switch both.
- Damage Calculator on phones: less padding around the page and inside the panels, so the fields
  and stat table get about 30px more width.
- Stat table on phones (Damage Calculator and Team Builder): the base stat sits in small text under
  the stat's name instead of in its own column, so the Stat Points slider is noticeably
  wider and easier to drag; the number box stays for typing an exact value.
- Damage Calculator on phones: Nature and Status sit side by side under the stat table with their
  labels on top, like Item and Ability, and the current-HP slider gets the full width.
- Damage Calculator on phones: the four move fields are a 2×2 grid; a long name wraps onto a
  second line instead of being cut off. Removing a move is a "Remove …" row at the top of its
  picker, which frees the field's width for the name.
- Damage Calculator: each side's panel no longer shows an "Attacker"/"Defender" heading or the
  "Regulation: Regulation M-C" line. Either side can attack, so the panels go by their Pokémon
  (the side tabs, "X's moves"); Export/Import move up to the top.

- Damage Calculator: Status uses the app's own picker, like Nature and Item, instead of the
  browser's native dropdown (on phones, the same full-screen sheet).

### Fixed

- Team Builder: gendered and Paldean forms (Basculegion-F, Indeedee-F, Meowstic-F,
  Oinkologne-F, Tauros-Paldea-Combat/-Blaze/-Aqua) listed every move instead of the ones they
  learn — their Showdown names now resolve to the move data (and Paldean Tauros' sprite and stats
  resolve too).
- Basculegion-F (and the other Showdown-named forms) showed no types and no ability choices in the
  Team Builder and the Damage Calculator — they now resolve like the sprite and stats do.

- Dark mode: the Damage Calculator's Pokémon search and the phone picker sheets' search boxes
  were near-white with light text, so what you typed couldn't be read.
- Damage Calculator: pressing Enter on a hidden ability or a Mega Stone without typing picked the
  list's first option instead of keeping the current one.
- Matchup Planner: a long opponent name (or the extra buttons beside it) no longer widens its card's
  first column out of line with the others; the name is cut off with "…" (hover for the full name).
- Damage Calculator field effects, checked against the games:
  - a critical hit now ignores Reflect, Light Screen and Aurora Veil (it used to be reduced by them);
  - Rising Voltage doubles against a grounded target in Electric Terrain; Misty Explosion (grounded
    user, Misty Terrain) and Psyblade (Electric Terrain) get ×1.5;
  - Hydro Steam is boosted ×1.5 in Sun instead of halved;
  - Utility Umbrella: a holder takes no Sun/Rain damage change, and its own Weather Ball, Solar
    Beam and Hydro Steam ignore Sun/Rain.
- Mega Floette written as "Floette-Eternal" (how Showdown exports it) got its base ability instead
  of Fairy Aura in the calculator and Speed Tiers.
- Faster loading without lists swapping: My Teams, the Matchup Planner, Tournaments and the
  header's team show the copy saved on this device right away and sync with the cloud in the
  background, updating only if something changed (a spinner shows only on a device with nothing
  saved yet). The Matchup Planner no longer shows your own opponents first and then switches to the
  prep group it was left on. Firestore now keeps a local cache, so a prep group's list shows in
  about 0.4s on a reload instead of 1–2s.
- Damage Calculator on tablets and touch screens: tapping a move, item or ability field no longer
  opens the device's text menu (iPadOS's Cut/Copy/Look Up bar, or the right-click menu in Chrome's
  iPad emulation) along with the list. On touch the field empties for a fresh search, with the
  current pick shown faintly until you type, and comes back if you close without picking. Mouse and
  keyboard still select the text so you can type over it.
- Notifications (e.g. "Copied calculation to clipboard") appear above the bar fixed to the bottom
  of the screen — the Damage Calculator's Pokémon bar, the Matchup Planner's team bar — instead of
  covering it.
- Damage Calculator on phones and tablets: the page no longer scrolls past the last panel into an
  empty gap with the footer hidden behind the roster bar. The page ends just above the bar, and
  the footer is hidden there (it still shows on wide screens and on the other pages).
- On phones, the pinned header no longer flashes white while scrolling (removed an unneeded blur
  effect, and the calculator's bar now pins exactly under the header with no hairline gap).
- On phones, iOS no longer zooms the page in when a field (Stat Points, stage, …) is tapped.

## 0.1.0 — 2026-08-08 to 2026-10-23

The first version: paste a team and its opponents, plan leads and backs, damage calculator, speed
tiers, tournaments, groups and the team page's saved calcs.

### 2026-10-23

#### Added

- Damage Calculator: an "Unburden active" toggle next to Status for a Pokémon with Unburden; on, it
  doubles the Speed shown in the panel (for once its item is gone).

#### Fixed

- Female Indeedee is available in Regulation M-C (the Damage Calculator's Pokémon search and
  anywhere else the regulation's Pokémon are listed); only the male form was there.

### 2026-10-22

#### Added

- A "Clear all calcs" button on the team page's Calcs tab removes every saved calc from the team,
  after a confirmation.

### 2026-10-21

#### Added

- A search box on the team page's Calcs tab: type a Pokémon (e.g. "Gholdengo") to see, under each
  of your Pokémon, only its calcs against that one. Works with the Pokémon names in either language.
- Damage Calculator: saving a calc that's already saved on that Pokémon does nothing; the save
  button shows a check ("Already saved on your team") instead.

#### Fixed

- Damage Calculator: against Focus Sash or Sturdy the damage rolls show the move's real damage
  (they were all capped at the target's HP minus 1); the verdict accounts for the save and says so
  ("guaranteed 2HKO (Focus Sash)").
- Damage Calculator: Life Orb's recoil rounds down (a tenth of max HP, rounded down), like the
  games; it was rounded up (e.g. 10.1% instead of 9.5%).

### 2026-10-19

#### Changed

- The Damage Calculator's calc line names what else changed the damage, like Showdown's: an ability
  that mattered ("Tough Claws Mega Metagross", "… Multiscale Dragonite"), "burned" when a burn
  halved the hit, and "Fairy Aura boosted" before a Fairy move.
- The team page's Calcs tab shows one Pokémon per row on phones (two from 640px), so the calc
  lists have room.

#### Fixed

- The Damage Calculator's calc line now says "in Electric Terrain", "in Sun" (or "in Sun and
  Electric Terrain") when the field's weather or terrain changed the damage, like Showdown's. A
  Mega-evolved Pokémon is written as its form ("Mega Staraptor") instead of "Staraptite Staraptor".

### 2026-10-15

#### Added

- **Save calcs to your team** from the Damage Calculator: one click on the button next to "Copy"
  saves the calc line (plain text, Showdown format) on your active team, under the left-side
  Pokémon — offensive when it's that Pokémon's move, defensive when it's the right side's.
- A **Calcs tab** on the team page: each Pokémon's card, collapsed to its sprite header until
  clicked, with its saved calcs underneath in collapsible Offensive and Defensive lists (with a
  remove button).
- Damage Calculator: a dashed "+" tile after each side's roster (and in the phone bar) adds a blank
  Pokémon and opens it, while the roster has room (up to 6).
- **Damage Calculator sets.** "Save set" in the Pokémon panel saves the current build (item,
  ability, nature, Stat Points, moves) under a name. Your sets are saved in the browser and sync
  to your account when signed in. The admin can save **public sets** that everyone sees. Sets
  show under their species in the Pokémon picker, tagged "Mine" or "Public", with rename and
  delete in place; saving under an existing name replaces that set. After picking (or saving) a
  set, "Save set" opens with its name filled in, so saving again overwrites it. Renaming a set to a
  name its species already uses is refused.
- The Damage Calculator remembers the right-hand side (its Pokémon, which one is open, Mega and
  Stat Point/nature edits) in the browser, so leaving the page and coming back resumes the work.
  Opening it from an opponent's "Open in Damage Calculator" still loads that opponent instead.
- **Damage Calculator accuracy pass**, checked roll for roll against Showdown's own damage calculator
  (including its Pokémon Champions mode): ~25 more abilities (Pixilate, Tough Claws, Sheer Force,
  Multiscale, Fluffy, Sharpness, Mega Sol, Aura Guard, …), variable-power moves (Low Kick, Grass
  Knot, Heavy Slam, Gyro Ball, Last Respects, Knock Off, Weather Ball, …), Body Press and Psyshock's
  stat swaps, Parental Bond. A "Fainted allies" input for Last Respects.
- The Damage Calculator is translated (English/Spanish), with its nav link and "Open in Damage
  Calculator" in an opponent's menu back.

#### Changed

- **The Damage Calculator is open to everyone**: its feature flag is gone, so its nav link always
  shows.
- "Open in Damage Calculator" is back as a calculator icon next to each opponent's name in the
  Matchup Planner (it had moved into the ⋮ menu), and now works for prep-group opponents too.
- The main menu is reordered: My Teams, Matchup Planner, Damage Calculator, Speed Tiers,
  Tournaments.
- Damage Calculator: each move's Crit toggle and its Effect count (Last Respects, Rage Fist) or hit
  count (multi-hit moves) moved from the Pokémon editor's move slots onto the move's row in the
  move list, right after the move's name (the damage stays on the right).
- Damage Calculator on phones and tablets: the open side's roster moves to a bar fixed to the bottom
  of the screen (like the Matchup Planner's team bar) and follows the side tabs; tap a Pokémon to
  open it, or the open one's × to remove it. The result card drops the VS sprites there, since the
  side tabs already show both Pokémon.
- Damage Calculator Field panel: the Weather and Terrain labels and their "None" buttons are gone;
  click the active weather or terrain again to turn it off.
- Damage Calculator: neither side is ever empty. Both start on the regulation's first Pokémon
  (the left side still loads your active team when there is one); removing the open Pokémon opens
  its neighbor, and removing the last one puts the default Pokémon back.
- Damage Calculator move lists: each move is a higher-contrast pill with its type icon on a slanted,
  type-colored cap, and the selected move gets a solid dark highlight. The result card shows the
  two Pokémon centered on top (left side vs. right side, shown even before a move is picked) and a button beside the calc line that
  copies it, in Showdown format, to the clipboard.
- Damage Calculator layout: the two Pokémon get more room (narrower middle column). Below 1280px the
  field moves into a drawer opened from a "Field setup" button in a bar that sticks to the top of
  the screen, right under the site header, with the page title in it (styled like the Matchup
  Planner's team bar). The button shows what's set as chips: each side's own
  conditions (Tailwind, screens, …) on its side, attacker left and defender right, and what applies
  to both (weather, terrain, Gravity, Fairy Aura) in the middle; the Pokémon sit side by side from 1024px.
  Below 1024px the two sides are tabs (each Pokémon's sprite) in that bar, above the Field setup
  button: only the open side's moves and panel show, under the result, with the roster as a
  row after the moves on phones.
- Header: its bottom border (and the Matchup Planner's bottom team bar's) is gray instead of white.
- Header: the active-team strip shows from 1280px; between 1024 and 1280px it overlapped the page
  links, so the Matchup Planner uses its bottom team bar there too.
- Damage Calculator: the Pokémon search is now a compact dropdown listing each species with its sets
  underneath (Showdown-style), instead of the Team Builder's search with abilities and base stats.
  Only "Blank Set" for now; sets from your teams, opponents and saved sets come next.
- Damage Calculator: the stats are one compact line each (stat, base, SP, slider, final, stage),
  plus the stat's in-battle value next to the stage, shown only when something changes it: stage,
  item (Choice Scarf/Band/Specs, Assault Vest, Iron Ball), ability (Huge Power, Guts, Swift Swim,
  …), weather, Tailwind, paralysis. Hover it for what's changing it. Final now shows Speed without
  the Choice Scarf.
- Damage Calculator: item and ability are plain name-only searchable lists, instead of the Team
  Builder's detailed rows with descriptions. Moves too, one per row, each with its own **Crit**
  toggle (replacing the field's single "Critical Hit") and, where it applies, an **Effect** count
  (Last Respects' fainted allies, Rage Fist's times hit) or a **Hits** count (Bullet Seed 2-5,
  Population Bomb 1-10, Triple Axel 1-3). Enter picks the top result in these searches. Clearing
  a move leaves its slot empty instead of moving the others up.
- Damage Calculator: one line under the stats with the Stat Points remaining (x / 66) and the
  nature. Stat Points are now capped at 66 in total, as in the game.

#### Fixed

- The Damage Calculator's calc line now writes its % range the way Showdown does ("25.8 - 31%").
- Damage Calculator: Protect no longer blocks contact moves from Unseen Fist (Mega Golurk) or
  Piercing Drill (Mega Excadrill); both hit through it at 1/4 damage, as in Pokémon Champions.
  The calc line notes "through Protect".
- Damage Calculator roster tiles: the item badge is no longer cut off at the corner, and the
  sprite shows the Mega form (following the Mega toggle for the open Pokémon) like the calc's other
  sprites.
- Damage Calculator: Assault Vest no longer reduces Psyshock (it hits Defense).
- Damage Calculator: Rage Fist's power now grows with the times the user was hit; Population Bomb
  is calculated as up to 10 hits (it was a single hit); a multi-hit move's total counts every hit,
  even past a KO, like Showdown's calc (stopping at the KO could show a range like 189-175).

### 2026-10-14

#### Added

- **Prep groups (collaborative Matchup Planner):** a shared opponent list for an event. Members add,
  edit, tag, group and order opponents together, live; each player's picks and notes stay private.
  Invite by link, several groups (one per event), archive, leave, owner removes members. Only the
  group's owner or whoever added an opponent can remove it. Copy opponents between your list and a
  group. See [docs/prep-groups.md](./docs/prep-groups.md).

### 2026-10-13

#### Added

- **Localization: English and Spanish.** A language menu in the header with two separate settings:
  the app's own text (English / Español) and the official Pokémon names (English, Spain Spanish or
  Latin-American Spanish) for Pokémon, forms, moves, items, abilities, types and natures. Saved
  data, pastes and exports stay in English. Search matches names in both languages, ignoring
  accents. See [docs/localization.md](./docs/localization.md).
- `npm run generate:names` to regenerate the localized name data from PokeAPI.

#### Changed

- **Pokémon picker** (Matchup Planner lead/back, Strategy combinations, tournament game picks): a
  Pokémon can only be in one slot of a group. Ones already used show dimmed with a tag ("L1",
  "B2", "#3"); picking one swaps it with the current slot. Older data with a repeat gets a warning
  ring on the repeated slot.
- **Pokémon quick card** (the hover/click card on rosters and picks) shows what matters at a glance:
  ability, item, the nature as the stat it raises and lowers, Speed, and the moves. An
  opponent's Speed is a best-guess range (single value when its nature implies max or no
  investment); your own Pokémon's is exact. Speed-doubling abilities (weather abilities, Unburden)
  add a "×2" line. The six-stat block moved out of this card — it stays on the Team Report cards.
- **One Mega per side:** turning a Mega on turns the others off, and a second Mega-capable pick
  starts in its base form. Older plans with two Megas on show only the first.
- Strategy tab: each common combination shows Leads above Back, with its notes box beside them
  matching their height.

#### Fixed

- The Pokémon hover/click card and the tournament round's opponent cards show the Mega form's
  ability (Mega Raichu X: Electric Surge), not the pasted base ability.
- Only one Pokémon card is open at a time: hovering a lead/back pick closes an opponent card opened
  by click, and the other way round.
- Navigating between pages no longer makes the header's team (and the signed-in avatar) disappear
  and reappear: the signed-in user, teams, opponents and tournaments stay in memory between pages
  and refresh in the background.
- Opening a lead/back picker (or a Pokémon card) no longer makes the page jump: for one frame the
  dropdown sat in the page flow, pushing the rows below it down and back.

### 2026-10-12

#### Added

- **Opponent organization:** manual ordering (drag or menu), tags with suggestions,
  duplicate-team detection on import, and variants (alternate versions of a team grouped under a
  main team, sharing its plan).
- **Team Report rework:**
  - Compact Pokémon cards (six per row) with a Stat Points table and type-coloured move pills.
  - A team "post" with creator, Poképaste link, replica code and a rich-text overview, plus an edit
    mode that also edits the name and the paste (with a live preview).
  - Sharing as a private or public link with an open or closed team sheet, on a public
    `/shared/[teamId]` page.
  - Strategy tab with two columns (common combinations and notes), and a breadcrumb title.
- Team Report calcs and matchups (benchmark calcs, per-opponent prep pages), built but hidden while
  on hold.

#### Changed

- My Teams rows: the menu only has Archive and Remove. Name and paste are edited on the team's page.

#### Fixed

- Z Mega abilities: Mega Garchomp Z now has Levitate, Mega Absol Z Sharpness, Mega Lucario Z Aura
  Guard.

### 2026-10-11

#### Fixed

- Opponent team sort order.

### 2026-09-15

#### Added

- More admin functions and feature flags per section.

#### Changed

- Theme update.

### 2026-09-08

#### Added

- **My Teams** and **Tournaments** sections.
- **Speed Tiers** page, with numeric speed search and a grouped view.

### 2026-09-01

#### Fixed

- Matchup Planner styles and layout on mobile and tablet.

### 2026-08-23

#### Added

- Support for multiple regulations.
- My Team section.

### 2026-08-22

#### Added

- Firebase: Google sign-in, with teams and opponents synced across devices through Firestore.

#### Changed

- Damage calculator hidden from the nav while its known issues are worked out.

### 2026-08-20 – 2026-08-21

#### Added

- Damage calculator, reworked to match Game Freak's damage formula.

#### Fixed

- Importing into the damage calculator, and its layout.

### 2026-08-12

#### Added

- Opponent search.
- Onboarding and missing sprites.

#### Fixed

- Team selection in the mobile header, the lead/back picker interaction, and sprite sizes.

### 2026-08-11

#### Changed

- Calculation updates, hover card design, and stats calculation.

### 2026-08-10

#### Changed

- Design and experience updates.
- Smaller build: removed the Material Symbols library and serve Pokémon sprites unoptimized.

### 2026-08-09

#### Added

- The app's own Pokémon sprites, team display and selection in the header, and stats calculation.

### 2026-08-08

#### Added

- **First version: the Matchup Planner.** Paste your team, paste opponents, plan leads and backs.
- Deployment setup.
