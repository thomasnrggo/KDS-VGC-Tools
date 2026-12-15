import { describe, expect, it } from "vitest";
import type { OfficialPlayer } from "./officialTournament";
import { packPlayers, unpackPlayers } from "./packPlayers";

const player: OfficialPlayer = {
  placing: 1,
  record: { wins: 15, losses: 2, ties: 0 },
  madeTopCut: true,
  dropped: false,
  team: [{ species: "Flabébé", item: "Life Orb", moves: ["Moonblast"] }],
  rounds: [{ opponentPlacing: null, result: "bye" }],
};

describe("packPlayers", () => {
  it("gives the same event back", () => {
    const event = { id: "1", title: "Las Vegas", players: [player] };
    const packed = packPlayers(event);
    expect(packed).not.toHaveProperty("players");
    expect(unpackPlayers(packed)).toEqual(event);
  });

  it("reads events saved before, and ones without players", () => {
    const event = { id: "1", players: [player] };
    expect(unpackPlayers(event)).toEqual(event);
    const skipped: { id: string; players?: OfficialPlayer[] } = { id: "2" };
    expect(packPlayers(skipped)).toEqual({ id: "2" });
  });

  it("fits a far larger event than plain fields could", () => {
    const players = Array.from({ length: 3000 }, (_, index) => ({ ...player, placing: index + 1 }));
    expect(packPlayers({ players }).packedPlayers!.length).toBeLessThan(1_000_000);
  });
});
