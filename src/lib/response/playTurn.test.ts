import { describe, expect, it } from "vitest";
import { moveEffects } from "./moveEffects";
import {
  actionMove,
  playTurn,
  startTurn,
  type Action,
  type Pair,
  type ResponseEvent,
  type StartInput,
} from "./playTurn";
import type { ParsedPokemon } from "@/types";

const mon = (species: string, rest: Partial<ParsedPokemon> = {}): ParsedPokemon => ({
  species,
  nature: "Hardy",
  evs: "32 HP",
  moves: ["Protect", "Tackle"],
  ...rest,
});

const FROSLASS = mon("Froslass", {
  item: "Froslassite",
  ability: "Cursed Body",
  nature: "Timid",
  evs: "2 HP / 32 SpA / 32 Spe",
  moves: ["Blizzard", "Shadow Ball", "Aurora Veil", "Protect"],
});
const CHARIZARD = mon("Charizard", {
  item: "Charizardite Y",
  ability: "Blaze",
  nature: "Modest",
  evs: "2 HP / 32 SpA / 32 Spe",
  moves: ["Heat Wave", "Weather Ball", "Solar Beam", "Protect"],
});
const RILLABOOM = mon("Rillaboom", {
  item: "Assault Vest",
  ability: "Grassy Surge",
  nature: "Adamant",
  evs: "32 HP / 32 Atk",
  moves: ["Fake Out", "Grassy Glide", "Wood Hammer", "High Horsepower"],
});
const SNEASLER = mon("Sneasler", {
  item: "Grassy Seed",
  ability: "Unburden",
  nature: "Jolly",
  evs: "2 HP / 32 Atk / 32 Spe",
  moves: ["Fake Out", "Close Combat", "Dire Claw", "Protect"],
});
const WHIMSICOTT = mon("Whimsicott", {
  item: "Focus Sash",
  ability: "Prankster",
  nature: "Timid",
  evs: "2 HP / 32 SpA / 32 Spe",
  moves: ["Tailwind", "Moonblast", "Encore", "Protect"],
});
const HEATRAN = mon("Heatran", {
  ability: "Flash Fire",
  nature: "Modest",
  evs: "32 HP / 32 SpA",
  moves: ["Heat Wave", "Flash Cannon", "Earth Power", "Protect"],
});
const GHOLDENGO = mon("Gholdengo", {
  ability: "Good as Gold",
  moves: ["Make It Rain", "Shadow Ball", "Trick Room", "Protect"],
});
const SNORLAX = mon("Snorlax", { ability: "Immunity", moves: ["Tackle", "Protect"] });
const BLISSEY = mon("Blissey", { ability: "Natural Cure", moves: ["Tackle", "Protect"] });

const PROTECT: Action = { kind: "protect" };
const hit = (move: string, target: 0 | 1 = 0): Action => ({ kind: "attack", move, target });

function play(
  yours: Pair,
  theirs: Pair,
  mine: [Action, Action],
  foes: [Action, Action] = [PROTECT, PROTECT],
  start: Omit<StartInput, "yours" | "theirs"> = {},
) {
  return playTurn(startTurn({ yours, theirs, ...start }), { yours: mine, theirs: foes });
}
const kinds = (events: ResponseEvent[]) =>
  events.map((event) => `${event.side}${event.index} ${event.kind}`);
const hitsOf = (events: ResponseEvent[], side: "yours" | "theirs", index: 0 | 1) =>
  events.flatMap((event) =>
    event.kind === "hit" && event.side === side && event.index === index ? event.targets : [],
  );

describe("startTurn", () => {
  it("keeps the slower Mega's weather: Charizard Y's sun replaces Froslass's snow", () => {
    const { field, events } = startTurn({
      yours: [FROSLASS, SNORLAX],
      theirs: [CHARIZARD, SNORLAX],
    });
    expect(field.weather).toBe("Sun");
    expect(kinds(events)).toEqual([
      "yours0 mega",
      "yours0 weather",
      "theirs0 mega",
      "theirs0 weather",
    ]);
    expect(events[3]).toMatchObject({ weather: "Sun", replaced: "Snow" });
  });

  it("sets a Mega's weather after the abilities of those that came in", () => {
    const pelipper = mon("Pelipper", { ability: "Drizzle" });
    const { field } = startTurn({ yours: [FROSLASS, SNORLAX], theirs: [pelipper, SNORLAX] });
    expect(field.weather).toBe("Snow");
  });

  it("Mega Evolves one a side: the first that can, the one chosen, or none", () => {
    const yours: Pair = [FROSLASS, CHARIZARD];
    const theirs: Pair = [SNORLAX, SNORLAX];
    const megas = (mega?: 0 | 1 | null) =>
      startTurn({ yours, theirs, mega: { yours: mega } })
        .events.filter((event) => event.kind === "mega")
        .map((event) => event.index);
    expect(megas()).toEqual([0]);
    expect(megas(1)).toEqual([1]);
    expect(megas(null)).toEqual([]);
    expect(() => startTurn({ yours, theirs, mega: { theirs: 0 } })).toThrow("can't Mega Evolve");
  });

  it("knows the base form of a species that names its Mega (Tatsugiri-Curly-Mega)", () => {
    const tatsugiri = mon("Tatsugiri-Curly-Mega", { item: "Tatsugirinite", ability: "Commander" });
    const { speeds } = play(
      [tatsugiri, SNORLAX],
      [SNORLAX, SNORLAX],
      [PROTECT, PROTECT],
      undefined,
      {
        mega: { yours: null },
      },
    );
    expect(speeds.yours[0]).toBeGreaterThan(0);
  });

  it("a stone holder that doesn't evolve has its base ability and Speed", () => {
    const { field, battlers } = startTurn({
      yours: [FROSLASS, SNORLAX],
      theirs: [SNORLAX, SNORLAX],
      mega: { yours: null },
    });
    expect(field.weather).toBeUndefined();
    expect(battlers[0].mon.item).toBeUndefined();
  });

  it("uses a Seed when its terrain comes up, which starts Unburden", () => {
    const tackles: [Action, Action] = [PROTECT, hit("Wood Hammer")];
    const result = play([SNEASLER, RILLABOOM], [SNORLAX, SNORLAX], tackles);
    expect(result.events).toContainEqual({
      kind: "item",
      side: "yours",
      index: 0,
      item: "Grassy Seed",
    });
    const without = play([SNEASLER, SNORLAX], [SNORLAX, SNORLAX], [PROTECT, PROTECT]);
    expect(result.speeds.yours[0]).toBe(without.speeds.yours[0] * 2);
  });

  it("Intimidate lowers Attack, White Herb undoes it once, Competitive answers", () => {
    const incineroar = mon("Incineroar", { ability: "Intimidate" });
    const { battlers } = startTurn({
      yours: [{ ...SNEASLER, item: "White Herb" }, mon("Milotic", { ability: "Competitive" })],
      theirs: [incineroar, SNORLAX],
    });
    expect(battlers[0]).toMatchObject({ itemUsed: true, stages: { atk: 0 } });
    expect(battlers[1].stages).toMatchObject({ atk: -1, spa: 2 });
  });
});

describe("playTurn", () => {
  it("only lets a Pokémon use moves it has", () => {
    expect(() =>
      play([SNORLAX, SNORLAX], [SNORLAX, SNORLAX], [hit("Earthquake"), PROTECT]),
    ).toThrow("Snorlax can't use Earthquake");
    expect(actionMove(RILLABOOM, { kind: "fakeOut", target: 0 })).toBe("Fake Out");
    // Assault Vest stops status moves.
    expect(actionMove({ ...SNORLAX, item: "Assault Vest" }, PROTECT)).toBeNull();
    expect(actionMove(WHIMSICOTT, hit("Encore"))).toBeNull();
  });

  it("Prankster Tailwind goes first and speeds up its partner this turn", () => {
    // Heatran is slower than Charizard, but not in Tailwind.
    const order = (first: Action) =>
      play(
        [SNORLAX, CHARIZARD],
        [WHIMSICOTT, HEATRAN],
        [PROTECT, hit("Heat Wave", 0)],
        [first, hit("Flash Cannon", 1)],
        { mega: { yours: null } },
      )
        .events.filter((event) => event.kind === "hit")
        .map((event) => event.side);
    expect(order({ kind: "tailwind" })[0]).toBe("theirs");
    expect(order(PROTECT)[0]).toBe("yours");
    const result = play(
      [SNORLAX, SNORLAX],
      [WHIMSICOTT, SNORLAX],
      [hit("Tackle"), hit("Tackle")],
      [{ kind: "tailwind" }, PROTECT],
    );
    expect(result.field.tailwind).toEqual({ yours: false, theirs: true });
  });

  it("Trick Room goes last, and the slowest moves first while it's up", () => {
    const attackers: [Action, Action] = [hit("Tackle"), hit("Tackle")];
    const set = play(
      [GHOLDENGO, SNORLAX],
      [BLISSEY, SNORLAX],
      [{ kind: "trickRoom" }, PROTECT],
      attackers,
    );
    expect(kinds(set.events).at(-1)).toBe("yours0 trickRoom");
    expect(set.field.trickRoom).toBe(true);
    const up = play(
      [CHARIZARD, SNORLAX],
      [SNORLAX, HEATRAN],
      [hit("Heat Wave"), PROTECT],
      [hit("Tackle"), PROTECT],
      { field: { trickRoom: true } },
    );
    const hits = up.events.filter((event) => event.kind === "hit");
    expect(hits[0].side).toBe("theirs");
  });

  it("a speed tie goes to the other side", () => {
    const { events } = play(
      [SNORLAX, BLISSEY],
      [SNORLAX, BLISSEY],
      [hit("Tackle"), PROTECT],
      [hit("Tackle"), PROTECT],
    );
    expect(events.find((event) => event.kind === "hit")?.side).toBe("theirs");
  });

  it("Fake Out flinches, except where it can't", () => {
    const fakeOut: [Action, Action] = [{ kind: "fakeOut", target: 0 }, PROTECT];
    const against = (first: ParsedPokemon, second = SNORLAX, field?: StartInput["field"]) =>
      play([SNEASLER, SNORLAX], [first, second], fakeOut, [hit(first.moves![0]), PROTECT], {
        field,
      });
    expect(kinds(against(SNORLAX).events)).toContain("theirs0 flinched");
    const ghost = against({ ...GHOLDENGO, moves: ["Shadow Ball"] });
    expect(kinds(ghost.events)).not.toContain("theirs0 flinched");
    expect(hitsOf(ghost.events, "yours", 0)[0]).toMatchObject({ blocked: "immune", percent: 0 });
    const farigiraf = mon("Farigiraf", { ability: "Armor Tail" });
    expect(hitsOf(against(SNORLAX, farigiraf).events, "yours", 0)[0].blocked).toBe("priority");
    const psychic = against(SNORLAX, SNORLAX, { terrain: "Psychic" });
    expect(hitsOf(psychic.events, "yours", 0)[0].blocked).toBe("priority");
    const cloak = against({ ...SNORLAX, item: "Covert Cloak" });
    expect(hitsOf(cloak.events, "yours", 0)[0].percent).toBeGreaterThan(0);
    expect(kinds(cloak.events)).not.toContain("theirs0 flinched");
  });

  it("Psychic Terrain and Armor Tail stop other priority moves too", () => {
    const glide = (foe: ParsedPokemon) =>
      play(
        [RILLABOOM, SNORLAX],
        [SNORLAX, foe],
        [hit("Grassy Glide"), PROTECT],
        [hit("Tackle"), PROTECT],
      );
    expect(hitsOf(glide(BLISSEY).events, "yours", 0)[0].percent).toBeGreaterThan(0);
    const tail = glide(mon("Farigiraf", { ability: "Armor Tail" }));
    expect(hitsOf(tail.events, "yours", 0)[0].blocked).toBe("priority");
  });

  it("Focus Sash saves from one big hit at full HP, and not twice", () => {
    const { events, hpLeft } = play(
      [HEATRAN, SNORLAX],
      [WHIMSICOTT, SNORLAX],
      [hit("Flash Cannon"), PROTECT],
      [hit("Moonblast", 1), PROTECT],
    );
    expect(hitsOf(events, "yours", 0)[0]).toMatchObject({
      saved: "Focus Sash",
      fainted: false,
      koChance: 0,
    });
    expect(hpLeft.theirs[0]).toBeGreaterThan(0);
    const two = play(
      [HEATRAN, { ...HEATRAN }],
      [WHIMSICOTT, SNORLAX],
      [hit("Flash Cannon"), hit("Flash Cannon")],
      [hit("Moonblast"), PROTECT],
    );
    expect(two.hpLeft.theirs[0]).toBe(0);
  });

  it("a multi-hit move goes through Focus Sash", () => {
    const urshifu = mon("Urshifu-Rapid-Strike", {
      ability: "Unseen Fist",
      nature: "Adamant",
      evs: "32 Atk",
      moves: ["Surging Strikes"],
    });
    const ember = mon("Charmander", { item: "Focus Sash", ability: "Blaze", moves: ["Tackle"] });
    const { events } = play(
      [urshifu, SNORLAX],
      [ember, SNORLAX],
      [hit("Surging Strikes"), PROTECT],
      [hit("Tackle"), PROTECT],
    );
    expect(hitsOf(events, "yours", 0)[0]).toMatchObject({ fainted: true, koChance: 1 });
  });

  it("Aurora Veil needs snow, then cuts damage by a third", () => {
    const veil: [Action, Action] = [{ kind: "auroraVeil" }, PROTECT];
    const inSun = play([FROSLASS, SNORLAX], [CHARIZARD, SNORLAX], veil);
    expect(inSun.events).toContainEqual({
      kind: "failed",
      side: "yours",
      index: 0,
      move: "Aurora Veil",
      reason: "no-snow",
    });
    const damage = (first: Action) =>
      hitsOf(
        play(
          [FROSLASS, BLISSEY],
          [HEATRAN, SNORLAX],
          [first, hit("Tackle")],
          [hit("Earth Power", 1), PROTECT],
        ).events,
        "theirs",
        0,
      )[0].percent;
    expect(damage({ kind: "auroraVeil" }) / damage(PROTECT)).toBeCloseTo(2 / 3, 1);
  });

  it("Protect blocks a hit; a spread move still hits the other at ×0.75", () => {
    const { events } = play(
      [HEATRAN, SNORLAX],
      [SNORLAX, BLISSEY],
      [hit("Heat Wave"), PROTECT],
      [PROTECT, hit("Tackle")],
    );
    const [first, second] = hitsOf(events, "yours", 0);
    expect(first).toMatchObject({ blocked: "protect", percent: 0 });
    expect(second.percent).toBeGreaterThan(0);
  });

  it("Earthquake hits its user's partner", () => {
    const garchomp = mon("Garchomp", {
      ability: "Rough Skin",
      evs: "32 Atk",
      moves: ["Earthquake"],
    });
    const { events, hpLeft } = play(
      [garchomp, HEATRAN],
      [SNORLAX, BLISSEY],
      [hit("Earthquake"), hit("Flash Cannon")],
    );
    expect(hitsOf(events, "yours", 0).at(-1)).toMatchObject({
      side: "yours",
      index: 1,
      fainted: true,
    });
    expect(hpLeft.yours[1]).toBe(0);
  });

  it("aims at the other foe once its target has fainted", () => {
    const frail = mon("Charmander", { ability: "Blaze" });
    const { events } = play(
      [
        { ...HEATRAN, moves: ["Earth Power"] },
        { ...HEATRAN, moves: ["Earth Power"] },
      ],
      [frail, BLISSEY],
      [hit("Earth Power"), hit("Earth Power")],
      [hit("Tackle"), hit("Tackle")],
    );
    expect(hitsOf(events, "yours", 1)[0].index).toBe(1);
  });

  it("Dragon Darts throws one at each, or both at one when the other Protects", () => {
    const dragapult = mon("Dragapult", {
      ability: "Clear Body",
      evs: "32 Atk",
      moves: ["Dragon Darts"],
    });
    const darts = (second: Action) =>
      hitsOf(
        play(
          [dragapult, SNORLAX],
          [SNORLAX, BLISSEY],
          [hit("Dragon Darts", 1), PROTECT],
          [hit("Tackle"), second],
        ).events,
        "yours",
        0,
      );
    expect(darts(hit("Tackle"))).toHaveLength(2);
    const both = darts(PROTECT);
    expect(both).toHaveLength(1);
    expect(both[0].percent).toBeGreaterThan(darts(hit("Tackle"))[0].percent * 1.8);
  });

  it("a resist berry works once, and Sitrus Berry heals at half", () => {
    const shuca = { ...HEATRAN, item: "Shuca Berry" };
    const quakes: [Action, Action] = [hit("Earth Power"), hit("Earth Power")];
    const { events } = play([HEATRAN, { ...HEATRAN }], [shuca, BLISSEY], quakes, [
      hit("Flash Cannon"),
      hit("Tackle"),
    ]);
    const first = hitsOf(events, "yours", 0)[0].percent;
    const second = hitsOf(events, "yours", 1)[0];
    expect(second.fainted || second.percent > first * 1.8).toBe(true);
    expect(events).toContainEqual({ kind: "item", side: "theirs", index: 0, item: "Shuca Berry" });

    const sitrus = play(
      [SNEASLER, BLISSEY],
      [{ ...SNORLAX, item: "Sitrus Berry", evs: "32 HP / 32 Def" }, BLISSEY],
      [hit("Close Combat"), PROTECT],
      [hit("Tackle", 1), PROTECT],
    );
    const [struck] = hitsOf(sitrus.events, "yours", 0);
    expect(struck.percent).toBeGreaterThanOrEqual(50);
    expect(sitrus.hpLeft.theirs[0]).toBeGreaterThan(100 - struck.percent + 20);
  });

  it("Sucker Punch fails on a target that isn't attacking", () => {
    const kingambit = mon("Kingambit", { ability: "Defiant", moves: ["Sucker Punch"] });
    const punch = (theirs: Action) =>
      kinds(
        play(
          [kingambit, SNORLAX],
          [GHOLDENGO, SNORLAX],
          [hit("Sucker Punch"), PROTECT],
          [theirs, PROTECT],
        ).events,
      );
    expect(punch(hit("Shadow Ball"))).toContain("yours0 hit");
    expect(punch({ kind: "trickRoom" })).toContain("yours0 failed");
  });

  it("Steel Roller needs a terrain, and ends it", () => {
    const metagross = mon("Metagross", { ability: "Clear Body", moves: ["Steel Roller"] });
    const roll = (terrain?: "Psychic") =>
      play([metagross, SNORLAX], [SNORLAX, BLISSEY], [hit("Steel Roller", 1), PROTECT], undefined, {
        field: { terrain },
      });
    expect(kinds(roll().events)).toContain("yours0 failed");
    const hitting = play(
      [metagross, SNORLAX],
      [SNORLAX, BLISSEY],
      [hit("Steel Roller"), PROTECT],
      [hit("Tackle"), PROTECT],
      { field: { terrain: "Psychic" } },
    );
    expect(hitsOf(hitting.events, "yours", 0)[0].percent).toBeGreaterThan(0);
    expect(hitting.field.terrain).toBeUndefined();
  });

  it("Solar Beam charges unless the sun is up", () => {
    const beam = (mega: 0 | null) =>
      kinds(
        play([CHARIZARD, SNORLAX], [SNORLAX, BLISSEY], [hit("Solar Beam"), PROTECT], undefined, {
          mega: { yours: mega },
        }).events,
      );
    expect(beam(0)).toContain("yours0 hit");
    expect(beam(null)).toContain("yours0 failed");
  });

  it("Icy Wind slows a target that hasn't moved yet", () => {
    const froslass = mon("Froslass", {
      ability: "Cursed Body",
      evs: "32 Spe",
      moves: ["Icy Wind"],
    });
    const { speeds } = play(
      [froslass, SNORLAX],
      [BLISSEY, SNORLAX],
      [hit("Icy Wind"), PROTECT],
      [hit("Tackle"), PROTECT],
    );
    // Blissey took it; Snorlax Protected.
    const { speeds: before } = play([SNORLAX, SNORLAX], [BLISSEY, SNORLAX], [PROTECT, PROTECT]);
    expect(speeds.theirs[0]).toBe(Math.floor((before.theirs[0] * 2) / 3));
    expect(speeds.theirs[1]).toBe(before.theirs[1]);
  });

  it("counts a partner's Fairy Aura, and Life Orb's recoil", () => {
    const floette = mon("Floette-Eternal", { item: "Floettite", ability: "Flower Veil" });
    const orb = { ...WHIMSICOTT, item: "Life Orb" };
    const moonblast = (partner: ParsedPokemon) =>
      play(
        [orb, partner],
        [SNORLAX, BLISSEY],
        [hit("Moonblast"), PROTECT],
        [hit("Tackle"), PROTECT],
      );
    const plain = moonblast(SNORLAX);
    const aura = moonblast(floette);
    const percent = (result: typeof plain) => hitsOf(result.events, "yours", 0)[0].percent;
    expect(percent(aura) / percent(plain)).toBeCloseTo(1.33, 1);
    expect(kinds(plain.events)).toContain("yours0 recoil");
  });

  it("leaves the start as it was, and gives the same turn with a shared cache", () => {
    const start = startTurn({ yours: [FROSLASS, HEATRAN], theirs: [WHIMSICOTT, RILLABOOM] });
    const before = JSON.stringify(start);
    const actions: { yours: [Action, Action]; theirs: [Action, Action] } = {
      yours: [{ kind: "auroraVeil" }, hit("Heat Wave")],
      theirs: [{ kind: "tailwind" }, { kind: "fakeOut", target: 1 }],
    };
    const cache = new Map();
    const fresh = playTurn(start, actions);
    expect(playTurn(start, actions, { cache })).toEqual(fresh);
    expect(playTurn(start, actions, { cache })).toEqual(fresh);
    expect(JSON.stringify(start)).toBe(before);
  });
});

describe("moveEffects", () => {
  it("reads what a move does from its description", () => {
    expect(moveEffects("Close Combat")?.selfStages).toEqual({ def: -1, spd: -1 });
    expect(moveEffects("Draco Meteor")?.selfStages).toEqual({ spa: -2 });
    expect(moveEffects("Flame Charge")?.selfStages).toEqual({ spe: 1 });
    expect(moveEffects("Electroweb")?.targetStages).toEqual({ spe: -1 });
    expect(moveEffects("Bulldoze")).toMatchObject({ targetStages: { spe: -1 }, hitsPartner: true });
    // Only a chance: not counted.
    expect(moveEffects("Bubble Beam")?.targetStages).toBeUndefined();
    expect(moveEffects("Heat Wave")?.hitsPartner).toBe(false);
    expect(moveEffects("Fake Out")?.charges).toBe(false);
    expect(moveEffects("Fly")?.charges).toBe(true);
    expect(moveEffects("Dragon Energy")?.usesOwnHp).toBe(true);
    expect(moveEffects("Steel Beam")?.hpCost).toBe(0.5);
    expect(moveEffects("Not A Move")).toBeNull();
  });
});
