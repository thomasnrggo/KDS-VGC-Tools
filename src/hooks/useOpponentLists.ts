"use client";

import { useEffect, useRef, useState } from "react";
import {
  EMPTY_OPPONENT_LISTS,
  getOpponentLists,
  setOpponentLists,
  syncOpponentLists,
} from "@/lib/storage/db";
import { generateId } from "@/lib/id";
import { useAuth } from "./useAuth";
import type { OpponentList, OpponentLists } from "@/types";

/** The last loaded lists, kept across page navigations (see useTeamFolders). */
let cached: OpponentLists | null = null;

const touched = (state: OpponentLists): OpponentLists => ({
  ...state,
  updatedAt: new Date().toISOString(),
});

/**
 * Your own Matchup Planner lists (docs/opponent-lists.md): this device's and,
 * signed in, the account's. Every change saves right away. Which opponent is
 * in which is on the opponent (Opponent.listId).
 */
export function useOpponentLists() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [state, setState] = useState<OpponentLists>(() => cached ?? EMPTY_OPPONENT_LISTS);
  const latest = useRef(state);
  const [isLoading, setIsLoading] = useState(() => cached === null);

  useEffect(() => {
    if (isAuthLoading) return;
    let cancelled = false;
    (user ? syncOpponentLists(user.uid) : getOpponentLists())
      .then((loaded) => {
        if (cancelled) return;
        cached = loaded;
        latest.current = loaded;
        setState(loaded);
        setIsLoading(false);
      })
      .catch((error) => {
        console.error("[opponent lists] failed to load:", error);
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, isAuthLoading]);

  function save(change: (current: OpponentLists) => OpponentLists) {
    const next = touched(change(latest.current));
    latest.current = next;
    cached = next;
    setState(next);
    void setOpponentLists(next).catch((error) =>
      console.error("[opponent lists] failed to save:", error),
    );
  }

  const lists: OpponentList[] = [...state.lists].sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    lists,
    isLoading,
    /** Creates a list and returns its id. */
    createList: (name: string): string => {
      const id = generateId();
      save((current) => ({
        ...current,
        lists: [
          ...current.lists,
          {
            id,
            name: name.trim(),
            sortOrder: Math.max(-1, ...current.lists.map((list) => list.sortOrder)) + 1,
          },
        ],
      }));
      return id;
    },
    renameList: (id: string, name: string) =>
      save((current) => ({
        ...current,
        lists: current.lists.map((list) =>
          list.id === id ? { ...list, name: name.trim() } : list,
        ),
      })),
    /** Removes the list itself — the caller moves its opponents out first. */
    deleteList: (id: string) =>
      save((current) => ({ ...current, lists: current.lists.filter((list) => list.id !== id) })),
  };
}
