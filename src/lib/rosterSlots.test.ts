import { describe, expect, it } from "vitest";
import {
  matchupPlanWithoutSlot,
  moveMap,
  teamWithPokemonMoved,
  notesWithoutSlot,
  shiftSlot,
  teamWithoutSlot,
  calcsLost,
  withoutLostCalcs,
  tournamentWithoutSlot,
  opponentRosterPaste,
  opponentWithNewTeam,
  opponentWithoutPokemon,
  opponentWithPokemonMoved,
} from "./rosterSlots";
import { createOpponent } from "./opponent";
import { EMPTY_PLAN } from "@/constants";
import { createTeam } from "./team";
import type { MatchupPlan, Tournament, TournamentGame } from "@/types";

const PASTE = ["Garchomp", "Pelipper", "Raichu", "Sneasler"]
  .map((species) => `${species}\nAbility: Pressure\n- Protect`)
  .join("\n\n");

describe("shiftSlot", () => {
  it("clears the removed slot and shifts later ones down", () => {
    expect(shiftSlot(1, 1)).toBeNull();
    expect(shiftSlot(0, 1)).toBe(0);
    expect(shiftSlot(3, 1)).toBe(2);
    expect(shiftSlot(null, 1)).toBeNull();
  });
});

describe("notesWithoutSlot", () => {
  it("re-keys notes and drops the removed Pokémon's", () => {
    expect(notesWithoutSlot({ 0: "a", 1: "b", 3: "d" }, 1)).toEqual({ 0: "a", 2: "d" });
  });
});

describe("saved calcs of Pokémon that leave", () => {
  const calc = (id: string, species: string | null) => ({ id, text: id, species, side: null });
  const team = {
    ...createTeam(PASTE, "Rain", "regulation-m-c"),
    calcs: [calc("a", "garchomp"), calc("b", "pelipper"), calc("c", "rillaboom"), calc("d", null)],
  };
  const ids = (calcs?: { id: string }[]) => calcs?.map(({ id }) => id);

  it("go with a removed Pokémon; the others' and unfiled ones stay", () => {
    expect(ids(teamWithoutSlot(team, 1).calcs)).toEqual(["a", "c", "d"]);
  });

  it("go with a swapped one, but not when it only moved or Mega Evolved", () => {
    const [garchomp, pelipper, ...rest] = team.pokemon;
    expect(ids(calcsLost(team, [garchomp, ...rest]))).toEqual(["b"]);
    const mega = { ...garchomp, species: "Garchomp-Mega" };
    expect(withoutLostCalcs(team, [pelipper, mega, ...rest])).toBe(team);
  });

  it("stay while another of the same Pokémon is on the team", () => {
    const twice = { ...team, pokemon: [...team.pokemon, team.pokemon[1]] };
    expect(ids(teamWithoutSlot(twice, 1).calcs)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("teamWithoutSlot", () => {
  it("removes the Pokémon and keeps combinations pointing at the same ones", () => {
    const team = {
      ...createTeam(PASTE, "Rain", "regulation-m-c"),
      combinations: [
        {
          id: "c1",
          leadPair: [0, 2] as [number, number],
          backPair: [1, 3] as [number, number],
          leadMega: [true, true] as [boolean, boolean],
          backMega: [true, true] as [boolean, boolean],
          notes: "",
        },
      ],
    };
    const next = teamWithoutSlot(team, 1);
    expect(next.pokemon.map((mon) => mon.species)).toEqual(["Garchomp", "Raichu", "Sneasler"]);
    expect(next.rawPaste).toContain("Sneasler");
    expect(next.rawPaste).not.toContain("Pelipper");
    expect(next.combinations?.[0].leadPair).toEqual([0, 1]);
    expect(next.combinations?.[0].backPair).toEqual([null, 2]);
  });
});

describe("matchupPlanWithoutSlot", () => {
  it("shifts your picks in every plan but not theirs", () => {
    const picks = {
      leadPair: [2, 3] as [number, number],
      backPair: [0, 1] as [number, number],
      leadMega: [true, true] as [boolean, boolean],
      backMega: [true, true] as [boolean, boolean],
    };
    const plan: MatchupPlan = {
      ...picks,
      backAlt: 4,
      notes: "",
      theirs: picks,
      morePlans: [{ id: "b", notes: "", ...picks }],
    };
    const next = matchupPlanWithoutSlot(plan, 2);
    expect(next.leadPair).toEqual([null, 2]);
    expect(next.backAlt).toBe(3);
    expect(next.theirs?.leadPair).toEqual([2, 3]);
    expect(next.morePlans?.[0].leadPair).toEqual([null, 2]);
  });
});

describe("tournamentWithoutSlot", () => {
  const game = (myPicks: TournamentGame["myPicks"]): TournamentGame => ({
    id: "g",
    result: null,
    opponentPicks: [0, 1, 2, 3],
    myPicks,
    notes: "",
  });
  const tournament = {
    id: "t",
    teamId: "team",
    rounds: [
      { games: [game([0, 1, 2, 3]), game([4, 5, null, null]), game([null, null, null, null])] },
    ],
  } as unknown as Tournament;

  it("shifts your picks in games played with the team", () => {
    const next = tournamentWithoutSlot(tournament, "team", 1);
    expect(next.rounds[0].games[0].myPicks).toEqual([0, null, 1, 2]);
    expect(next.rounds[0].games[0].opponentPicks).toEqual([0, 1, 2, 3]);
    expect(next.rounds[0].games[1].myPicks).toEqual([3, 4, null, null]);
  });

  it("leaves other teams' tournaments alone", () => {
    expect(tournamentWithoutSlot(tournament, "other", 1)).toBe(tournament);
  });
});

describe("moving a Pokémon", () => {
  it("maps every slot to where its Pokémon ends up", () => {
    // [A, B, C, D]: A to the third place → [B, C, A, D].
    const right = moveMap(0, 2);
    expect([0, 1, 2, 3].map(right)).toEqual([2, 0, 1, 3]);
    // D to the front → [D, A, B, C].
    const left = moveMap(3, 0);
    expect([0, 1, 2, 3].map(left)).toEqual([1, 2, 3, 0]);
  });

  it("reorders the roster, its paste, notes and combinations together", () => {
    const team = {
      ...createTeam(PASTE, "Rain", "regulation-m-c"),
      pokemonNotes: { 0: "chomp", 3: "sneasler" },
      combinations: [
        {
          id: "c1",
          leadPair: [0, 1] as [number, number],
          backPair: [2, 3] as [number, number],
          leadMega: [true, true] as [boolean, boolean],
          backMega: [true, true] as [boolean, boolean],
          notes: "",
        },
      ],
    };
    const next = teamWithPokemonMoved(team, 0, 2);
    expect(next.pokemon.map((mon) => mon.species)).toEqual([
      "Pelipper",
      "Raichu",
      "Garchomp",
      "Sneasler",
    ]);
    expect(next.rawPaste.indexOf("Raichu")).toBeLessThan(next.rawPaste.indexOf("Garchomp"));
    expect(next.pokemonNotes).toEqual({ 2: "chomp", 3: "sneasler" });
    // Still Garchomp + Pelipper in front, Raichu + Sneasler behind.
    expect(next.combinations?.[0].leadPair).toEqual([2, 0]);
    expect(next.combinations?.[0].backPair).toEqual([1, 3]);
    expect(teamWithPokemonMoved(team, 1, 1)).toBe(team);
  });
});

describe("opponentWithPokemonMoved", () => {
  const paste = [
    "Incineroar @ Sitrus Berry\n- Fake Out",
    "Rillaboom",
    "Pelipper\nTera Type: Water",
  ];
  const opponent = createOpponent("Rain", paste.join("\n\n"), "m-a");
  const theirs = {
    leadPair: [0, 2] as [number, number],
    backPair: [1, null] as [number, null],
    leadMega: [true, true] as [boolean, boolean],
    backMega: [true, true] as [boolean, boolean],
  };
  const planned = {
    ...opponent,
    plansByTeamId: {
      mine: {
        ...EMPTY_PLAN,
        leadPair: [0, 1] as [number, number],
        theirs,
        pokemonNotes: { 0: "cat", 2: "bird" },
        morePlans: [{ ...EMPTY_PLAN, id: "b", leadPair: [2, 3] as [number, number], theirs }],
      },
    },
  };

  it("moves the roster and the paste as written", () => {
    const { team } = opponentWithPokemonMoved(planned, 2, 0);
    expect(team.pokemon.map((mon) => mon.species)).toEqual(["Pelipper", "Incineroar", "Rillaboom"]);
    expect(team.rawPaste).toBe([paste[2], paste[0], paste[1]].join("\n\n"));
  });

  it("keeps their picks and notes on the same Pokémon, and yours untouched", () => {
    const plan = opponentWithPokemonMoved(planned, 2, 0).plansByTeamId.mine;
    expect(plan.leadPair).toEqual([0, 1]);
    expect(plan.theirs).toMatchObject({ leadPair: [1, 0], backPair: [2, null] });
    expect(plan.pokemonNotes).toEqual({ 1: "cat", 0: "bird" });
    expect(plan.morePlans?.[0]).toMatchObject({
      leadPair: [2, 3],
      theirs: { leadPair: [1, 0], backPair: [2, null] },
    });
  });

  it("changes nothing for a move out of range", () => {
    expect(opponentWithPokemonMoved(planned, 0, 3)).toBe(planned);
  });
});

describe("editing an opponent's roster", () => {
  const paste = ["Incineroar @ Sitrus Berry\nTera Type: Water", "Rillaboom", "Pelipper"];
  const opponent = {
    ...createOpponent("Rain", paste.join("\n\n"), "m-a"),
    plansByTeamId: {
      mine: {
        ...EMPTY_PLAN,
        leadPair: [2, 1] as [number, number],
        theirs: {
          leadPair: [0, 2] as [number, number],
          backPair: [1, null] as [number, null],
          leadMega: [true, true] as [boolean, boolean],
          backMega: [true, true] as [boolean, boolean],
        },
        pokemonNotes: { 0: "cat", 2: "bird" },
      },
    },
  };

  it("removes a Pokémon, its picks and notes, leaving the rest and your picks", () => {
    const next = opponentWithoutPokemon(opponent, 0);
    expect(next.team.rawPaste).toBe("Rillaboom\n\nPelipper");
    const plan = next.plansByTeamId.mine;
    expect(plan.leadPair).toEqual([2, 1]);
    expect(plan.theirs).toMatchObject({ leadPair: [null, 1], backPair: [0, null] });
    expect(plan.pokemonNotes).toEqual({ 1: "bird" });
  });

  it("writes only what's known about a changed Pokémon, and keeps the others as pasted", () => {
    const [cat, monkey, bird] = opponent.team.pokemon;
    const text = opponentRosterPaste(opponent.team, [
      cat,
      { ...monkey, item: "Assault Vest" },
      bird,
    ]);
    expect(text).toBe([paste[0], "Rillaboom @ Assault Vest\nLevel: 50", "Pelipper"].join("\n\n"));
  });

  it("follows the Pokémon through a new paste", () => {
    const team = createTeam("Pelipper\n\nArchaludon\n\nIncineroar", "Rain", "m-a");
    const plan = opponentWithNewTeam(opponent, team).plansByTeamId.mine;
    // Rillaboom (1) was swapped for Archaludon in the same place.
    expect(plan.theirs).toMatchObject({ leadPair: [2, 0], backPair: [1, null] });
    expect(plan.pokemonNotes).toEqual({ 2: "cat", 0: "bird" });
  });

  it("clears the pick of a Pokémon that's gone", () => {
    const team = createTeam("Rillaboom\n\nPelipper", "Rain", "m-a");
    const plan = opponentWithNewTeam(opponent, team).plansByTeamId.mine;
    expect(plan.theirs).toMatchObject({ leadPair: [null, 1], backPair: [0, null] });
  });
});
