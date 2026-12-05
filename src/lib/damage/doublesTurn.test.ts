import { describe, expect, it } from "vitest";
import { simulateTurn } from "./doublesTurn";
import type { ParsedPokemon } from "@/types";

const SNEASLER: ParsedPokemon = {
  species: "Sneasler",
  item: "White Herb",
  ability: "Unburden",
  nature: "Adamant",
  evs: "2 HP / 32 Atk / 32 Spe",
  moves: ["Fake Out", "Dire Claw", "Close Combat", "Rock Slide"],
};
const SWAMPERT: ParsedPokemon = {
  species: "Swampert",
  item: "Leftovers",
  ability: "Damp",
  nature: "Impish",
  evs: "30 HP / 20 Def / 16 SpD",
  moves: ["Wave Crash", "High Horsepower", "Yawn", "Protect"],
};
const INCINEROAR: ParsedPokemon = {
  species: "Incineroar",
  item: "Chople Berry",
  ability: "Intimidate",
  nature: "Careful",
  evs: "32 HP / 16 Def / 14 SpD / 4 Spe",
  moves: ["Fake Out", "Flare Blitz", "Darkest Lariat", "Parting Shot"],
};
const GHOLDENGO: ParsedPokemon = {
  species: "Gholdengo",
  item: "Life Orb",
  ability: "Good as Gold",
  nature: "Modest",
  evs: "32 SpA / 32 Spe / 2 HP",
  moves: ["Make It Rain", "Shadow Ball", "Nasty Plot", "Protect"],
};

describe("simulateTurn", () => {
  const base = { yours: [SNEASLER, SWAMPERT], theirs: [INCINEROAR, GHOLDENGO] } as const;

  it("adds both of yours on one target: Sneasler + Swampert KO the Chople Incineroar", () => {
    const result = simulateTurn({ ...base, yours: [...base.yours], theirs: [...base.theirs] });
    const onIncineroar = result.focusFire.find((f) => f.side === "yours" && f.target === 0)!;
    expect(onIncineroar.hits[0]!.move).toBe("Close Combat");
    expect(onIncineroar.hits[1]!.move).toBe("Wave Crash");
    expect(onIncineroar.kos).toBe(true);
  });

  it("orders by priority then Speed, and Trick Room reverses Speed", () => {
    const normal = simulateTurn({ yours: [...base.yours], theirs: [...base.theirs] });
    const trickRoom = simulateTurn({
      yours: [...base.yours],
      theirs: [...base.theirs],
      trickRoom: true,
    });
    const first = (r: typeof normal) => `${r.order[0].side}${r.order[0].index}`;
    expect(first(normal)).toBe("yours0"); // Sneasler
    expect(first(trickRoom)).not.toBe("yours0");
  });

  it("Fake Out goes first and its target doesn't move", () => {
    const result = simulateTurn({
      yours: [...base.yours],
      theirs: [...base.theirs],
      fakeOut: { theirs: { user: 0, target: 0 } },
    });
    expect(result.order[0]).toMatchObject({ side: "theirs", index: 0, move: "Fake Out" });
    expect(result.events).toContainEqual({ kind: "flinched", side: "yours", index: 0 });
  });

  it("a spread move hits both of the other side", () => {
    const garchomp: ParsedPokemon = {
      species: "Garchomp",
      ability: "Rough Skin",
      nature: "Jolly",
      evs: "32 Atk / 32 Spe",
      moves: ["Earthquake"],
    };
    const result = simulateTurn({ yours: [garchomp, SWAMPERT], theirs: [...base.theirs] });
    const quake = result.events.find(
      (event) => event.kind === "hit" && event.side === "yours" && event.index === 0,
    );
    expect(quake && quake.kind === "hit" && quake.targets.length).toBe(2);
  });

  describe("Dragon Darts", () => {
    const dragapult: ParsedPokemon = {
      species: "Dragapult",
      ability: "Clear Body",
      nature: "Jolly",
      evs: "32 Atk / 32 Spe",
      moves: ["Dragon Darts"],
    };
    const darts = (theirs: [ParsedPokemon, ParsedPokemon]) => {
      const result = simulateTurn({ yours: [dragapult, SWAMPERT], theirs, focus: { yours: 0 } });
      const hit = result.events.find(
        (event) => event.kind === "hit" && event.side === "yours" && event.index === 0,
      );
      return hit?.kind === "hit" ? hit.targets : [];
    };
    const garchomp: ParsedPokemon = {
      species: "Garchomp",
      nature: "Jolly",
      evs: "32 Atk / 32 Spe",
      moves: ["Earthquake"],
    };
    const sylveon: ParsedPokemon = {
      species: "Sylveon",
      nature: "Modest",
      evs: "32 HP / 32 SpA",
      moves: ["Hyper Voice"],
    };

    it("throws one dart at each foe when both can be hit", () => {
      const targets = darts([garchomp, SWAMPERT]);
      expect(targets.map((t) => t.index)).toEqual([0, 1]);
      expect(targets.every((t) => t.percent > 0)).toBe(true);
    });

    it("throws both at the target when the other is immune (a Fairy type)", () => {
      const split = darts([garchomp, SWAMPERT]);
      const focused = darts([garchomp, sylveon]);
      expect(focused.map((t) => t.index)).toEqual([0]);
      expect(focused[0].percent).toBeGreaterThan(split[0].percent);
    });
  });
});
