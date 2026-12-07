/** One of your own opponent lists in the Matchup Planner (docs/opponent-lists.md) — private, unlike a prep group. */
export interface OpponentList {
  id: string;
  name: string;
  /** Position in the list picker, lowest first. */
  sortOrder: number;
}

/**
 * Your opponent lists — which opponent is in which is on the opponent itself
 * (Opponent.listId). This device's storage, synced to `users/{uid}/meta/opponentLists`.
 */
export interface OpponentLists {
  lists: OpponentList[];
  updatedAt: string;
}
