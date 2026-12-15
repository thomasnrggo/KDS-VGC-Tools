import { describe, expect, it } from "vitest";
import type { OfficialPlayer } from "./officialTournament";
import { aggregateTeamResults, runOf, teamKey, teamMatchups } from "./teamResults";

const player = (
  placing: number,
  species: string[],
  rounds: OfficialPlayer["rounds"] = [],
): OfficialPlayer => ({
  placing,
  record: { wins: 0, losses: 0, ties: 0 },
  madeTopCut: false,
  dropped: false,
  team: species.map((name) => ({
    species: name,
    ...(name === "Charizard" && { item: "Charizardite Y" }),
  })),
  rounds,
});
const win = (opponentPlacing: number) => ({ opponentPlacing, result: "win" as const });
const loss = (opponentPlacing: number) => ({ opponentPlacing, result: "loss" as const });

const A = ["Heatran", "Rillaboom"];
const events = [
  {
    title: "Small",
    startDate: "2026-12-05",
    players: [
      player(1, A, [{ opponentPlacing: null, result: "bye" }, win(2), win(3)]),
      player(2, ["Charizard", "Sneasler"], [loss(1)]),
      // The same six in another order: a mirror for the first.
      player(3, ["Rillaboom", "Heatran"], [loss(1)]),
    ],
  },
  {
    title: "Large",
    startDate: "2026-12-12",
    players: [
      player(1, A, [loss(2), { opponentPlacing: 3, result: "tie" as const }]),
      player(2, ["Basculegion"], [win(1)]),
      player(3, ["Sneasler"]),
      player(4, ["Pelipper"]),
    ],
  },
];

describe("aggregateTeamResults", () => {
  const [result, ...rest] = aggregateTeamResults(events);

  it("pools the same team across tournaments, without mirrors, ties and byes", () => {
    expect(rest).toEqual([]);
    expect(result).toMatchObject({ key: "Heatran|Rillaboom", copies: 3, tournaments: 2 });
    expect([result.won, result.lost]).toEqual([1, 1]);
  });

  it("keeps the run of its best finish, the larger event's when level", () => {
    expect(result.best).toMatchObject({ placing: 1, tournament: "Large", date: "2026-12-12" });
    expect(result.best.rounds).toEqual([
      { result: "loss", opponentPlacing: 2, opponent: ["Basculegion"] },
      { result: "tie", opponentPlacing: 3, opponent: ["Sneasler"] },
    ]);
  });

  it("includes a team asked for, even brought once", () => {
    expect(aggregateTeamResults(events, ["Basculegion", "Nobody"]).map((team) => team.key)).toEqual(
      ["Basculegion", "Heatran|Rillaboom"],
    );
  });

  it("names the opponent's Mega, and gives a bye no opponent", () => {
    const { players } = events[0];
    expect(runOf(players[0], players).slice(0, 2)).toEqual([
      { result: "bye" },
      { result: "win", opponentPlacing: 2, opponent: ["Charizard-Mega-Y", "Sneasler"] },
    ]);
  });
});

describe("teamKey", () => {
  it("ignores order and Megas", () => {
    expect(teamKey(["Sneasler", "Charizard-Mega-Y"])).toBe("Charizard|Sneasler");
  });
});

describe("teamMatchups", () => {
  // A real M-D team's record.
  const { losses, wins } = teamMatchups({
    won: 104,
    lost: 104,
    versus: [
      { species: "Rillaboom", won: 67, lost: 69 },
      { species: "Primarina", won: 38, lost: 21 },
      { species: "Basculegion", won: 11, lost: 31 },
      { species: "Whimsicott", won: 13, lost: 23 },
      { species: "Pelipper", won: 0, lost: 9 },
    ],
  });

  it("finds what it loses to and beats more than usual", () => {
    expect(losses.map(({ species, clear }) => [species, clear])).toEqual([
      ["Basculegion", true],
      ["Whimsicott", false],
    ]);
    expect(wins.map(({ species, clear }) => [species, clear])).toEqual([["Primarina", true]]);
  });

  it("says nothing without matches to compare", () => {
    expect(teamMatchups({ won: 0, lost: 0, versus: [] })).toEqual({ losses: [], wins: [] });
    const perfect = { won: 40, lost: 0, versus: [{ species: "Heatran", won: 20, lost: 0 }] };
    expect(teamMatchups(perfect)).toEqual({ losses: [], wins: [] });
  });
});
