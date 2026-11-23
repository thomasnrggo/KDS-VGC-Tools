import { describe, expect, it } from "vitest";
import {
  defaultTeams,
  eventWinners,
  folderFormat,
  sortMetaTeams,
  teamUsageLookup,
  metaTeamPokemon,
  teamSpeciesKey,
  withDefaultTeam,
  withoutDefaultTeam,
} from "./defaultTeams";
import type { MetaDocument } from "./meta/metaDocument";
import type { MetaTeam } from "./meta/aggregateMeta";

const SET = `=== [gen9championsvgc2026regmc] Defaults/Sun ===

Charizard @ Charizardite Y
Ability: Blaze
- Heat Wave

Venusaur @ Focus Sash
Ability: Chlorophyll
- Sleep Powder

=== [gen9championsvgc2026regmc] Defaults/Rain ===

Pelipper @ Damp Rock
Ability: Drizzle
- Hurricane
`;

describe("defaultTeams", () => {
  it("lists the set's teams with their Pokémon and a species key", () => {
    const teams = defaultTeams(SET);
    expect(teams.map((team) => team.label)).toEqual(["Sun", "Rain"]);
    expect(teams[0].pokemon.map((mon) => mon.species)).toEqual(["Charizard", "Venusaur"]);
    expect(teams[0].key).toBe(teamSpeciesKey(["Venusaur", "Charizard-Mega-Y"]));
  });

  it("removes one team and keeps the rest as they were", () => {
    const next = withoutDefaultTeam(SET, 0);
    expect(defaultTeams(next).map((team) => team.label)).toEqual(["Rain"]);
    expect(next).toContain("Pelipper @ Damp Rock");
    expect(next).not.toContain("Charizard");
  });

  it("adds a team at the end under a header in the set's format", () => {
    const next = withDefaultTeam(SET, "Trick Room / Hatterene", [
      { species: "Hatterene", item: "Life Orb", ability: "Magic Bounce", moves: ["Trick Room"] },
    ]);
    expect(folderFormat(next)).toBe("gen9championsvgc2026regmc");
    const teams = defaultTeams(next);
    expect(teams.map((team) => team.label)).toEqual(["Sun", "Rain", "Trick Room - Hatterene"]);
    expect(teams[2].pokemon[0]).toMatchObject({ species: "Hatterene", item: "Life Orb" });
  });

  it("adds to an empty set without a format tag", () => {
    const next = withDefaultTeam("", "Solo", [{ species: "Pikachu" }]);
    expect(next.startsWith("=== Solo ===")).toBe(true);
    expect(defaultTeams(next)).toHaveLength(1);
  });
});

describe("metaTeamPokemon", () => {
  const team: MetaTeam = {
    species: ["Charizard", "Venusaur"],
    teams: 5,
    usage: 0.1,
    topUsage: 0.1,
    winRate: 0.6,
    rounds: 20,
    best: { placing: 1, tournament: "Puebla" },
  };
  const finalistTeam = [
    { species: "Venusaur", item: "Focus Sash" },
    { species: "Charizard", item: "Charizardite Y" },
  ];
  const meta = {
    regulationId: "regulation-m-c",
    updatedAt: "",
    official: {
      source: "",
      division: "Masters",
      tournaments: [
        {
          id: "a",
          title: "Puebla",
          startDate: "2026-10-01",
          endDate: "2026-10-02",
          teams: 100,
          finalists: [{ placing: 1, record: { wins: 9, losses: 1, ties: 0 }, team: finalistTeam }],
        },
      ],
      teams: 100,
      topTeams: 32,
      pokemon: [],
    },
  } as MetaDocument;

  it("uses a finalist's own team sheet when one had exactly these Pokémon", () => {
    expect(metaTeamPokemon(team, meta)).toEqual({ pokemon: finalistTeam, source: "finalist" });
  });

  it("falls back to the common sets (none here without metagame entries)", () => {
    const other = { ...team, species: ["Pelipper", "Archaludon"] };
    expect(metaTeamPokemon(other, meta)).toEqual({ pokemon: [], source: "common" });
  });

  it("lists each event's winner, the newest event first", () => {
    const older = {
      ...meta.official.tournaments[0],
      id: "b",
      title: "Nice",
      endDate: "2026-09-01",
    };
    const withTwo = {
      ...meta,
      official: { ...meta.official, tournaments: [older, meta.official.tournaments[0]] },
    } as MetaDocument;
    const winners = eventWinners(withTwo);
    expect(winners.map((winner) => winner.tournament.id)).toEqual(["a", "b"]);
    expect(winners[0].key).toBe(teamSpeciesKey(["Charizard", "Venusaur"]));
  });
});

describe("sortMetaTeams", () => {
  const make = (name: string, teams: number, topUsage: number, winRate: number, rounds: number) =>
    ({
      species: [name],
      teams,
      usage: 0,
      topUsage,
      winRate,
      rounds,
      best: { placing: 1, tournament: "" },
    }) as MetaTeam;
  const popular = make("Popular", 90, 0.05, 0.5, 600);
  const strong = make("Strong", 30, 0.09, 0.58, 200);
  const tiny = make("Tiny", 2, 0.01, 0.9, 16);
  const names = (teams: MetaTeam[]) => teams.map((team) => team.species[0]);

  it("orders by top-cut usage, by usage, or by win rate with small samples last", () => {
    expect(names(sortMetaTeams([popular, tiny, strong], "topCut"))).toEqual([
      "Strong",
      "Popular",
      "Tiny",
    ]);
    expect(names(sortMetaTeams([tiny, strong, popular], "usage"))).toEqual([
      "Popular",
      "Strong",
      "Tiny",
    ]);
    expect(names(sortMetaTeams([tiny, popular, strong], "winRate"))).toEqual([
      "Strong",
      "Popular",
      "Tiny",
    ]);
  });
});

describe("teamUsageLookup", () => {
  const six = ["A", "B", "C", "D", "E", "F"];
  const usage = teamUsageLookup({
    teams: 100,
    topTeams: 32,
    minTeams: 1,
    entries: [
      { species: "A|B|C|D|E|G", teams: 9, top: 2, won: 30, played: 50, best: 3 },
      { species: "A|B|C|D|E|F", teams: 4, top: 1, won: 10, played: 20, best: 8 },
      { species: "A|B|C|D|E|H", teams: 2, top: 0, won: 4, played: 10, best: 50 },
    ],
  });

  it("finds a team brought as is", () => {
    expect(usage(teamSpeciesKey(six))).toMatchObject({ entry: { teams: 4 }, closest: null });
  });

  it("else gives the most brought team sharing five of its six", () => {
    const result = usage(teamSpeciesKey(["A", "B", "C", "D", "E", "Z"]));
    expect(result.entry).toBeNull();
    expect(result.closest).toMatchObject({ species: "A|B|C|D|E|G", teams: 9 });
  });
});
