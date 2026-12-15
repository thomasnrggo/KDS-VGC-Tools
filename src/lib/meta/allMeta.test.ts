import { describe, expect, it } from "vitest";
import { summarizeAll, type SavedEvent } from "./allMeta";

const event = (id: string, startDate: string, species: string, community = false): SavedEvent => ({
  id,
  title: id,
  date: startDate,
  startDate,
  endDate: startDate,
  division: "",
  join: { sheets: 1, standings: 1, matched: 1 },
  ...(community && { community }),
  players: [
    {
      placing: 1,
      record: { wins: 1, losses: 0, ties: 0 },
      madeTopCut: true,
      dropped: false,
      team: [{ species }],
      rounds: [],
    },
  ],
});

describe("summarizeAll", () => {
  const all = summarizeAll(
    [
      event("old", "2026-12-02", "Garchomp", true),
      event("regional", "2026-12-13", "Rillaboom"),
      event("cup", "2026-12-20", "Rillaboom", true),
    ],
    (players) => players.map(({ placing, record, team }) => ({ placing, record, team })),
  );

  it("counts both kinds, and tells them apart", () => {
    expect(all.teams).toBe(3);
    expect(all.tournaments.map((tournament) => !!tournament.community)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("takes the last two weeks as recent, the only ones with finalists", () => {
    expect(all.recent.tournamentIds).toEqual(["regional", "cup"]);
    expect(all.recent.pokemon.map((mon) => [mon.species, mon.usage])).toEqual([["Rillaboom", 1]]);
    expect(all.tournaments.map((tournament) => !!tournament.finalists)).toEqual([
      false,
      true,
      true,
    ]);
  });
});
