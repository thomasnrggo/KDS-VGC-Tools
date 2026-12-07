"use client";

import { useSyncExternalStore } from "react";

/** "personal" for My opponents, "list:<id>" for one of your own lists, or a prep group's id. */
export type PlannerSource = "personal" | (string & {});

const LIST_PREFIX = "list:";

/** The planner source for one of your own lists (docs/opponent-lists.md). */
export function listSource(listId: string): PlannerSource {
  return `${LIST_PREFIX}${listId}`;
}

/** The list id a planner source names, or null when it's My opponents or a group. */
export function listIdOfSource(source: PlannerSource): string | null {
  return source.startsWith(LIST_PREFIX) ? source.slice(LIST_PREFIX.length) : null;
}

const STORAGE_KEY = "plannerSource";
const listeners = new Set<() => void>();
let cached: PlannerSource | null = null;

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot(): PlannerSource {
  if (cached === null) {
    try {
      cached = window.localStorage.getItem(STORAGE_KEY) || "personal";
    } catch {
      cached = "personal";
    }
  }
  return cached;
}

/** Which opponent list the Matchup Planner shows — remembered per browser, like the theme. */
export function setPlannerSource(source: PlannerSource) {
  cached = source;
  try {
    window.localStorage.setItem(STORAGE_KEY, source);
  } catch {
    // Storage unavailable — still applies for this page load.
  }
  listeners.forEach((listener) => listener());
}

export function usePlannerSource(): PlannerSource {
  return useSyncExternalStore(subscribe, getSnapshot, () => "personal");
}
