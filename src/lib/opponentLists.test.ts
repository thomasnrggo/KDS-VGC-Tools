import { describe, expect, it } from "vitest";
import { inScope, withListId } from "@/hooks/useOpponentActions";
import { listIdOfSource, listSource } from "@/hooks/usePlannerSource";
import { copyOpponent } from "./groupOpponents";
import { createOpponent } from "./opponent";

const opponent = createOpponent("Sun", "Charizard @ Charizardite Y", "regulation-m-d");

describe("opponent lists", () => {
  it("puts an opponent in a list and back in My opponents (no listId left behind)", () => {
    const inList = withListId(opponent, "sydney");
    expect(inList.listId).toBe("sydney");
    expect(withListId(inList, null)).not.toHaveProperty("listId");
  });

  it("scopes to one list, My opponents (null), or everything", () => {
    const inList = withListId(opponent, "sydney");
    expect(inScope(inList, { listId: "sydney" })).toBe(true);
    expect(inScope(inList, { listId: null })).toBe(false);
    expect(inScope(opponent, { listId: null })).toBe(true);
    expect(inScope(inList)).toBe(true);
  });

  it("names a list as a planner source", () => {
    expect(listIdOfSource(listSource("sydney"))).toBe("sydney");
    expect(listIdOfSource("personal")).toBeNull();
    expect(listIdOfSource("some-group-id")).toBeNull();
  });

  it("a copy doesn't carry the list it came from", () => {
    expect(copyOpponent(withListId(opponent, "sydney"), "copy")).not.toHaveProperty("listId");
  });
});
