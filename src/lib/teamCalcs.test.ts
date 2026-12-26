import { describe, expect, it } from "vitest";
import {
  calcModifiers,
  calcKoGroup,
  calcOutdated,
  calcMove,
  calcPercentRange,
  calcMatchesSearch,
  calcsAgainst,
  calcsBetween,
  calcLineParts,
  calcThreat,
  hasSavedCalc,
  outdatedCalcs,
  findCalcSpecies,
  parseCalcLine,
  parseCalcPaste,
} from "./teamCalcs";
import { parseTeam } from "./parseTeam";

const MY_TEAM = parseTeam(
  [
    "Charizard @ Charizardite Y",
    "Farigiraf @ Sitrus Berry",
    "Garchomp @ Garchompite Z",
    "Incineroar @ Sitrus Berry",
    "Rillaboom @ Miracle Seed",
    "Sylveon @ Fairy Feather",
  ].join("\n\n"),
);

// Excerpt of a real prep document, quirks included (a stray "'+", a
// comment line, a Spanish note at the end of a calc).
const PASTE = `https://pokepast.es/2189336ac9f03dba

Charizard
Defensive
32+ Atk Tough Claws Lycanroc-Dusk Accelerock vs. 16 HP / 18 Def Mega Charizard Y: 192-228 (113.6 - 134.9%) -- guaranteed OHKO
1 1 SpA Archaludon Electro Shot vs. 16 HP / 0 SpD Mega Charizard Y: 158-188 (93.4 - 111.2%) -- 62.5% chance to OHKO'+
Garchomp
Offensive
19+ SpA Mega Garchomp Z Helping Hand Earth Power vs. 32 HP / 2 SpD Kingambit: 188-222 (90.8 - 107.2%) -- 43.75% chance to OHKO
Defensive
28+ Atk Life Orb Adaptability Basculegion Last Respects vs. 1 HP / 0 Def Mega Garchomp Z: 164-195 (89.1 - 105.9%) -- 37.5% chance to OHKO
;)
Incineroar
Offensive
3 Atk Incineroar Flare Blitz vs. 27 HP / 0 Def Gholdengo: 164-194 (86.7 - 102.6%) -- 68.75% chance to OHKO (teniendo en cuenta el RECOIL de LIFEORB).
`;

describe("findCalcSpecies", () => {
  it("prefers the longest name and reads Mega forms for the sprite", () => {
    expect(findCalcSpecies("32+ Atk Tough Claws Lycanroc-Dusk Accelerock")).toEqual({
      spriteKey: "lycanroc-dusk",
      identity: "lycanroc-dusk",
    });
    expect(findCalcSpecies("16 HP / 0 SpD Mega Charizard Y")).toEqual({
      spriteKey: "charizard-mega-y",
      identity: "charizard",
    });
    expect(findCalcSpecies("32+ SpA Fairy Aura Mega Floette Light of Ruin")?.identity).toBe(
      "floette",
    );
    expect(findCalcSpecies("4 HP / 14 Def Basculegion-F")?.identity).toBe("basculegion-female");
  });
});

describe("parseCalcLine", () => {
  it("reads attacker, defender, range and verdict", () => {
    const parsed = parseCalcLine(
      "32 Atk Tyranitar Knock Off (97.5 BP) vs. 31 HP / 28 Def Farigiraf: 174-206 (76.9 - 91.1%) -- guaranteed 2HKO after sandstorm damage",
    );
    expect(parsed.attacker?.identity).toBe("tyranitar");
    expect(parsed.defender?.identity).toBe("farigiraf");
    expect(parsed.percent).toBe("76.9 - 91.1%");
    expect(parsed.verdict).toBe("guaranteed 2HKO after sandstorm damage");
  });

  it("returns nothing for a non-calc line", () => {
    expect(parseCalcLine(";)")).toEqual({});
  });
});

describe("parseCalcPaste", () => {
  it("files lines under section headers and sides, keeping comments and dropping the URL", () => {
    const { calcs, calcCount } = parseCalcPaste(PASTE, MY_TEAM);
    expect(calcCount).toBe(5);
    expect(calcs.map((c) => [c.species, c.side, c.text.slice(0, 12)])).toEqual([
      ["charizard", "defensive", "32+ Atk Toug"],
      ["charizard", "defensive", "1 1 SpA Arch"],
      ["garchomp", "offensive", "19+ SpA Mega"],
      ["garchomp", "defensive", "28+ Atk Life"],
      ["garchomp", "defensive", ";)"],
      ["incineroar", "offensive", "3 Atk Incine"],
    ]);
  });

  it("infers the Pokémon and side of a calc outside any section", () => {
    const { calcs } = parseCalcPaste(
      "32+ Atk Sneasler Dire Claw vs. 13 HP / 32 Def Sylveon: 156-186 (85.2 - 101.6%) -- 6.25% chance to OHKO",
      MY_TEAM,
    );
    expect(calcs[0]).toMatchObject({ species: "sylveon", side: "defensive" });
  });

  it("keeps a comment that mentions a Pokémon as a comment", () => {
    const { calcs } = parseCalcPaste("Charizard\nwatch out for Kingambit", MY_TEAM);
    expect(calcs).toMatchObject([{ species: "charizard", text: "watch out for Kingambit" }]);
  });
});

describe("calcsAgainst", () => {
  it("keeps the calcs whose threat is on the opponent's roster", () => {
    const { calcs } = parseCalcPaste(PASTE, MY_TEAM);
    const opponent = parseTeam("Basculegion @ Life Orb\n\nKingambit @ Black Glasses");
    expect(calcsAgainst(calcs, opponent).map((c) => calcThreat(c)?.identity)).toEqual([
      "kingambit",
      "basculegion",
    ]);
  });
});

describe("parseCalcLine's % range", () => {
  it("also reads a range with a % after both numbers", () => {
    expect(
      parseCalcLine(
        "32 Atk Basculegion Wave Crash vs. 0 HP / 0 Def Sneasler: 204-240 (131.6% - 154.8%) -- guaranteed OHKO",
      ).percent,
    ).toBe("131.6 - 154.8%");
  });
});

describe("hasSavedCalc", () => {
  const saved = {
    id: "1",
    species: "basculegion",
    side: "offensive" as const,
    text: "32 SpA Basculegion-F Shadow Ball vs. 0 HP / 0 SpD Gholdengo: 100-118 (59.5 - 70.2%) -- guaranteed 2HKO",
  };

  it("finds the same calc on the same Pokémon, ignoring extra whitespace", () => {
    expect(
      hasSavedCalc([saved], "basculegion", `  ${saved.text.replace(" vs. ", "  vs.  ")} `),
    ).toBe(true);
  });

  it("doesn't match another Pokémon's calc or a different line", () => {
    expect(hasSavedCalc([saved], "pelipper", saved.text)).toBe(false);
    expect(hasSavedCalc([saved], "basculegion", saved.text.replace("32 SpA", "31 SpA"))).toBe(
      false,
    );
  });
});

describe("calcMatchesSearch", () => {
  const offensive = {
    id: "1",
    species: "basculegion",
    side: "offensive" as const,
    text: "32 SpA Basculegion-F Shadow Ball vs. 0 HP / 0 SpD Life Orb Gholdengo: 100-118 (59.5 - 70.2%) -- guaranteed 2HKO",
  };
  const defensive = {
    id: "2",
    species: "basculegion",
    side: "defensive" as const,
    text: "30 SpA Mega Raichu Y Zap Cannon vs. 32 HP / 1 SpD Basculegion-F: 80-95 (47.8 - 56.6%) -- guaranteed 2HKO",
  };

  it("matches on the other Pokémon, not on yours", () => {
    expect(calcMatchesSearch(offensive, ["gholdengo"])).toBe(true);
    expect(calcMatchesSearch(offensive, ["basculegion"])).toBe(false);
    expect(calcMatchesSearch(defensive, ["raichu"])).toBe(true);
    expect(calcMatchesSearch(defensive, ["gholdengo"])).toBe(false);
  });

  it("matches partial names, any of several terms, and the translated name", () => {
    expect(calcMatchesSearch(offensive, ["ghold"])).toBe(true);
    expect(calcMatchesSearch(defensive, ["gholdengo", "raichu"])).toBe(true);
    expect(calcMatchesSearch(offensive, ["foo"], () => "Gholdengo FOO")).toBe(true);
  });
});

describe("calcsBetween", () => {
  const { calcs } = parseCalcPaste(PASTE, MY_TEAM);
  const mon = (species: string) => ({ species });

  it("keeps only calcs between the two groups, split by side", () => {
    const result = calcsBetween(calcs, [mon("Garchomp")], [mon("Kingambit"), mon("Basculegion")]);
    expect(result.offensive.map((calc) => calc.text)).toEqual([
      expect.stringContaining("Earth Power vs. 32 HP / 2 SpD Kingambit"),
    ]);
    expect(result.defensive.map((calc) => calc.text)).toEqual([
      expect.stringContaining("Basculegion Last Respects"),
    ]);
  });

  it("works from their side: one of theirs against several of yours", () => {
    const result = calcsBetween(calcs, [mon("Charizard"), mon("Garchomp")], [mon("Lycanroc-Dusk")]);
    expect(result.offensive).toEqual([]);
    expect(result.defensive).toHaveLength(1);
  });

  it("sorts by the other side's order, then highest damage first", () => {
    const line = (attacker: string, target: string, max: number) => ({
      id: `${attacker}-${target}-${max}`,
      text: `${attacker} Move vs. ${target}: 1-2 (${max - 10} - ${max}%) -- possible 2HKO`,
      species: "garchomp",
      side: "offensive" as const,
    });
    const sorted = calcsBetween(
      [
        line("Garchomp", "Kingambit", 60),
        line("Garchomp", "Rillaboom", 90),
        line("Garchomp", "Kingambit", 80),
      ],
      [mon("Garchomp")],
      [mon("Kingambit"), mon("Rillaboom")],
    );
    expect(sorted.offensive.map((calc) => calc.id)).toEqual([
      "Garchomp-Kingambit-80",
      "Garchomp-Kingambit-60",
      "Garchomp-Rillaboom-90",
    ]);
  });

  it("keeps a Mega and its base form apart when the form is given", () => {
    const line = (id: string, target: string) => ({
      id,
      text: `Basculegion-F Ice Beam vs. 0 HP / 0 SpD ${target}: 1-2 (60 - 70%) -- guaranteed 2HKO`,
      species: "basculegion-f",
      side: "offensive" as const,
    });
    const lines = [line("scarf", "Choice Scarf Garchomp"), line("mega", "Mega Garchomp Z")];
    const ids = (mega?: boolean) =>
      calcsBetween(lines, [mon("Basculegion-F")], [{ species: "Garchomp", mega }]).offensive.map(
        (calc) => calc.id,
      );
    expect(ids(true)).toEqual(["mega"]);
    expect(ids(false)).toEqual(["scarf"]);
    expect(ids(undefined)).toEqual(["scarf", "mega"]);
  });

  it("is empty when no calc connects them", () => {
    expect(calcsBetween(calcs, [mon("Sylveon")], [mon("Kingambit")])).toEqual({
      offensive: [],
      defensive: [],
    });
  });
});

describe("calcLineParts", () => {
  it("cuts out the % range and the KO chance, joining back to the line", () => {
    const line =
      "32 Atk Garchomp Earthquake vs. 4 HP / 0 Def Raichu: 160-190 (113.6 - 134.9%) -- guaranteed OHKO";
    const parts = calcLineParts(line);
    expect(parts).toEqual({
      before: "32 Atk Garchomp Earthquake vs. 4 HP / 0 Def Raichu: 160-190 ",
      percent: "(113.6 - 134.9%)",
      between: " -- ",
      verdict: "guaranteed OHKO",
    });
    expect(parts.before + parts.percent + parts.between + parts.verdict).toBe(line);
  });

  it("leaves a line without a result whole", () => {
    expect(calcLineParts("Garchomp Earthquake vs. Raichu")).toEqual({
      before: "Garchomp Earthquake vs. Raichu",
      percent: "",
      between: "",
      verdict: "",
    });
  });
});

describe("By KO helpers", () => {
  const LINE =
    "19+ SpA Mega Garchomp Z Helping Hand Earth Power vs. 32 HP / 2 SpD Kingambit: 188-222 (90.8 - 107.2%) -- 43.75% chance to OHKO";
  it("reads the move, the range and the KO group", () => {
    expect(calcMove(LINE)).toBe("Earth Power");
    expect(calcMove("32+ Atk Lycanroc-Dusk Accelerock vs. 0 HP Charizard: 1-2 (1 - 2%)")).toBe(
      "Accelerock",
    );
    expect(
      calcMove(
        "24 SpA Aerilate Mega Salamence Hyper Voice (spread) vs. 27 HP Meganium: 1-2 (67 - 80.2%)",
      ),
    ).toBe("Hyper Voice");
    expect(calcMove("Kingambit is slow")).toBeNull();
    expect(calcPercentRange(LINE)).toEqual({ min: 90.8, max: 107.2 });
    expect(calcKoGroup(LINE)).toBe(1);
  });
  it("takes the group from the verdict, else from the highest roll; 4 is four or more", () => {
    const line = (result: string) =>
      `0 Atk Incineroar Flare Blitz vs. 0 HP / 0 Def Sneasler: ${result}`;
    expect(calcKoGroup(line("1-2 (40 - 52%) -- 12.5% chance to 2HKO"))).toBe(2);
    expect(calcKoGroup(line("1-2 (30 - 34%) -- possible 3HKO after Leftovers recovery"))).toBe(3);
    expect(calcKoGroup(line("1-2 (10 - 12%) -- possible 9HKO"))).toBe(4);
    expect(calcKoGroup(line("1-2 (45 - 55%)"))).toBe(2);
    expect(calcKoGroup("Watch out for Trick Room")).toBeNull();
  });
});

describe("calcOutdated", () => {
  const MEGANIUM = {
    species: "Meganium",
    item: "Meganiumite",
    nature: "Modest",
    evs: "27 HP / 27 SpA / 12 Spe",
    moves: ["Solar Beam", "Weather Ball", "Dazzling Gleam", "Protect"],
  };
  const offensive = (text: string) => ({
    id: "1",
    species: "meganium",
    side: "offensive" as const,
    text,
  });
  const defensive = (text: string) => ({
    id: "2",
    species: "meganium",
    side: "defensive" as const,
    text,
  });
  const HIT =
    "27+ SpA Mega Sol Mega Meganium Weather Ball vs. 32 HP / 1 SpD Kingambit: 1-2 (186.8 - 219.8%) -- guaranteed OHKO";
  const TAKEN =
    "32 Atk Kingambit Iron Head vs. 27 HP / 0 Def Mega Meganium: 1-2 (82.4 - 96.7%) -- guaranteed 2HKO";
  it("matches a set as it is", () => {
    expect(calcOutdated(offensive(HIT), MEGANIUM)).toEqual([]);
    expect(calcOutdated(defensive(TAKEN), MEGANIUM)).toEqual([]);
  });
  it("flags changed Stat Points, nature and a dropped move", () => {
    expect(calcOutdated(offensive(HIT), { ...MEGANIUM, evs: "27 HP / 20 SpA / 19 Spe" })).toEqual([
      "statPoints",
    ]);
    expect(calcOutdated(offensive(HIT), { ...MEGANIUM, nature: "Timid" })).toEqual(["nature"]);
    expect(calcOutdated(offensive(HIT), { ...MEGANIUM, moves: ["Solar Beam", "Protect"] })).toEqual(
      ["move"],
    );
    expect(calcOutdated(defensive(TAKEN), { ...MEGANIUM, evs: "32 HP / 27 SpA / 7 Spe" })).toEqual([
      "statPoints",
    ]);
    expect(
      calcOutdated(defensive(TAKEN.replace("0 Def", "0+ Def")), { ...MEGANIUM, nature: "Modest" }),
    ).toEqual(["nature"]);
  });
  it("reads a stat stage first, and no sign as no nature to check", () => {
    const boosted = HIT.replace("27+ SpA", "+1 27 SpA");
    expect(calcOutdated(offensive(boosted), { ...MEGANIUM, nature: "Timid" })).toEqual([]);
    expect(calcOutdated(offensive(boosted), { ...MEGANIUM, evs: "27 HP / 20 SpA" })).toEqual([
      "statPoints",
    ]);
  });
  it("leaves notes alone", () => {
    expect(
      calcOutdated(
        { id: "3", species: "meganium", side: null, text: "Lead with Froslass" },
        MEGANIUM,
      ),
    ).toEqual([]);
  });
});

describe("outdatedCalcs", () => {
  it("finds the whole team's changed calcs, leaving matching ones, notes and removed Pokémon's", () => {
    const team = [
      { species: "Garchomp", evs: "32 Atk", moves: ["Earthquake"] },
      { species: "Incineroar", evs: "32 HP", moves: ["Fake Out"] },
    ];
    const calc = (id: string, species: string, text: string) => ({
      id,
      species,
      side: "offensive" as const,
      text,
    });
    const hit = "vs. 0 HP / 0 Def Raichu: 100-120 (80 - 96%) -- guaranteed 2HKO";
    const calcs = [
      calc("matches", "garchomp", `32 Atk Garchomp Earthquake ${hit}`),
      calc("points", "garchomp", `10 Atk Garchomp Earthquake ${hit}`),
      calc("move", "incineroar", `0 Atk Incineroar Flare Blitz ${hit}`),
      calc("removed", "rillaboom", `32 Atk Rillaboom Wood Hammer ${hit}`),
      calc("note", "garchomp", "Watch out for Fairies"),
    ];
    expect(outdatedCalcs(calcs, team).map(({ id }) => id)).toEqual(["points", "move"]);
  });
});

describe("calcModifiers", () => {
  it("reads Helping Hand and both sides' stat stages", () => {
    expect(
      calcModifiers(
        "+2 32+ Atk Mega Garchomp Z Helping Hand Earthquake (spread) vs. 0 HP / -1 0 Def Incineroar: 90-106 (45.2 - 53.2%) -- 32% chance to 2HKO",
      ),
    ).toEqual({
      helpingHand: true,
      attackStage: { stage: 2, stat: "Atk" },
      defenseStage: { stage: -1, stat: "Def" },
    });
  });

  it("finds nothing in a plain calc", () => {
    expect(
      calcModifiers(
        "32 SpA Choice Specs Flutter Mane Moonblast vs. 2 HP / 0 SpD Garchomp: 150-178 (81 - 96%) -- guaranteed 2HKO",
      ),
    ).toEqual({ helpingHand: false, attackStage: undefined, defenseStage: undefined });
  });
});
