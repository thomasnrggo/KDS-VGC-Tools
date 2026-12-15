import { describe, expect, it } from "vitest";
import {
  limitlessSpeciesName,
  parseLimitlessEvent,
  skipReason,
  type LimitlessStanding,
} from "./limitless";

const mon = (id: string, name: string, item = "Life Orb") => ({
  id,
  name,
  item,
  ability: "intimidate",
  attacks: ["fake out", "Protect"],
  nature: "Adamant",
});
const standing = (
  player: string,
  placing: number | null,
  wins: number,
  losses: number,
  drop: number | null = null,
): LimitlessStanding => ({
  player,
  placing,
  record: { wins, losses, ties: 0 },
  drop,
  decklist: [mon("incineroar", "Incineroar", "gengarite")],
});

describe("limitlessSpeciesName", () => {
  it("gives Showdown's names", () => {
    const names = [
      ["basculegion-f", "Basculegion ♀", "Basculegion-F"],
      ["ninetales-alola", "Alolan Ninetales", "Ninetales-Alola"],
      ["rotom-wash", "Wash Rotom", "Rotom-Wash"],
      ["floette-eternal", "Eternal Flower Floette", "Floette-Eternal"],
      ["kommo-o", "Kommo-o", "Kommo-o"],
      ["porygon-z", "Porygon-Z", "Porygon-Z"],
      ["iron-hands", "Iron Hands", "Iron Hands"],
    ];
    for (const [id, name, expected] of names)
      expect(limitlessSpeciesName({ id, name })).toBe(expected);
  });
});

describe("skipReason", () => {
  it("wants team lists and best of three throughout", () => {
    const phase = (mode: string) => ({ phase: 1, type: "SWISS", mode });
    expect(skipReason({ decklists: true, phases: [phase("BO3"), phase("BO3")] })).toBeNull();
    expect(skipReason({ decklists: true, phases: [phase("BO1"), phase("BO3")] })).toBe(
      "best of one",
    );
    expect(skipReason({ decklists: false, phases: [phase("BO3")] })).toBe("no team lists");
  });
});

describe("parseLimitlessEvent", () => {
  const standings = [
    standing("dropped", null, 0, 2, 2),
    standing("second", 2, 2, 1),
    standing("ninth", null, 1, 1, 2),
    standing("first", 1, 3, 0),
  ];
  const pairings = [
    { phase: 2, round: 3, player1: "first", player2: "second", winner: "first" },
    { phase: 1, round: 1, player1: "first", player2: "dropped", winner: "first" },
    { phase: 1, round: 1, player1: "second", winner: "second" },
    { phase: 1, round: 2, player1: "ninth", player2: "dropped", winner: -1 },
    { phase: 1, round: 2, player1: "second", player2: "ninth", winner: 0 },
  ];
  const players = parseLimitlessEvent(standings, pairings)!;

  it("orders by placing, then by record", () => {
    expect(players.map(({ placing, record }) => [placing, record.wins])).toEqual([
      [1, 3],
      [2, 2],
      [3, 1],
      [4, 0],
    ]);
    expect(players.map((player) => player.madeTopCut)).toEqual([true, true, false, false]);
    expect(players[3].dropped).toBe(true);
  });

  it("reads rounds in order, leaving out unplayed ones", () => {
    expect(players[0].rounds).toEqual([
      { opponentPlacing: 4, result: "win" },
      { opponentPlacing: 2, result: "win" },
    ]);
    expect(players[1].rounds.map((round) => round.result)).toEqual(["bye", "tie", "loss"]);
    expect(players[3].rounds).toEqual([{ opponentPlacing: 1, result: "loss" }]);
  });

  it("spells names our way and keeps no player's", () => {
    expect(players[0].team[0]).toMatchObject({
      item: "Gengarite",
      ability: "Intimidate",
      moves: ["Fake Out", "Protect"],
    });
    expect(JSON.stringify(players)).not.toMatch(/first|second|ninth/);
  });

  it("waits for a winner, and for enough teams", () => {
    expect(parseLimitlessEvent([standing("a", null, 1, 0)], [])).toBeNull();
    expect(
      parseLimitlessEvent(
        [standing("a", 1, 1, 0), { ...standing("b", 2, 0, 1), decklist: null }],
        [],
      ),
    ).toBeNull();
  });
});
