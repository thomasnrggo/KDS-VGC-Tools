import { describe, expect, it } from "vitest";
import {
  regulationForDate,
  regulationForEvent,
  regulationForTeams,
  regulationInTitle,
} from "./regulationPeriods";

describe("regulationForDate", () => {
  it("places events in the regulation in play on their start date", () => {
    expect(regulationForDate("2026-12-14")).toBe("regulation-m-d");
    expect(regulationForDate("2026-12-02")).toBe("regulation-m-d");
    expect(regulationForDate("2026-12-01")).toBe("regulation-m-c");
    expect(regulationForDate("2026-10-24")).toBe("regulation-m-c");
    expect(regulationForDate("2026-09-09")).toBe("regulation-m-c");
    expect(regulationForDate("2026-09-08")).toBe("regulation-m-b");
    expect(regulationForDate("2026-06-12")).toBe("regulation-m-a");
    expect(regulationForDate("2026-01-01")).toBeNull();
  });

  it("leaves events after the last known regulation without one", () => {
    expect(regulationForDate("2027-03-03")).toBeNull();
  });
});

describe("regulationInTitle", () => {
  it("reads the ways organizers write it", () => {
    for (const title of [
      "Intimidators Champions Challenge #59 REG M-D",
      "Sheep Cup#16[Reg M-D](TWD600 to 1st)",
      "VGC Trainer School; champions M/D #1",
      "ApexVGC REG MD TOUR-1 (Prize-Shiny Tatsugiri)",
      "REG. M-D|👑CROWN FIGHT Bo3 TOUR #94👑",
    ])
      expect(regulationInTitle(title), title).toBe("regulation-m-d");
    expect(regulationInTitle("Weekly Regulation M-C Cup")).toBe("regulation-m-c");
  });

  it("finds none in titles that don't name one, or name two", () => {
    for (const title of [
      "Amyverse VGC Champions Arena #23 ❤️ Cash Prize!",
      "MC Cup #4",
      "Team M-Dragon Open",
      "From M-C to M-D Special",
      "Regulation M-Z Cup",
    ])
      expect(regulationInTitle(title), title).toBeNull();
  });
});

describe("regulationForEvent", () => {
  it("goes by the title first, then by the date", () => {
    expect(regulationForEvent("M-C Farewell Cup", "2026-12-05")).toBe("regulation-m-c");
    expect(regulationForEvent("M-D Early Access", "2026-11-30")).toBe("regulation-m-d");
    expect(regulationForEvent("Sitrus-Series|MD|#86", "2026-12-09")).toBe("regulation-m-d");
  });
});

describe("regulationForTeams", () => {
  const old = [{ species: "Rillaboom" }, { species: "Incineroar" }];
  const teams = (withHeatran: number) =>
    Array.from({ length: 100 }, (_, i) =>
      i < withHeatran ? [...old, { species: "Heatran" }] : old,
    );

  it("files an event none of whose teams use the new Pokémon under the regulation before", () => {
    expect(regulationForTeams("2027 Las Vegas Regional", "2026-12-04", teams(0))).toBe(
      "regulation-m-c",
    );
    expect(regulationForTeams("Some Cup", "2026-12-04", teams(40))).toBe("regulation-m-d");
  });

  it("takes a title at its word, and leaves other regulations alone", () => {
    expect(regulationForTeams("Reg M-D Cup", "2026-12-04", teams(0))).toBe("regulation-m-d");
    expect(regulationForTeams("Puebla", "2026-10-24", teams(0))).toBe("regulation-m-c");
  });

  it("counts a newcomer's forms", () => {
    const droopy = [[{ species: "Tatsugiri-Droopy" }]];
    expect(regulationForTeams("Some Cup", "2026-12-04", droopy)).toBe("regulation-m-d");
  });
});
