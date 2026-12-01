"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "teamFoldersCollapsed";

const listeners = new Set<() => void>();

/** The current value once read or toggled — also keeps the toggle working for this page load when localStorage is unavailable. */
let cached: boolean | null = null;

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot(): boolean {
  if (cached === null) {
    try {
      cached = window.localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      cached = false;
    }
  }
  return cached;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Whether My Teams' folder panel is collapsed to a rail of icons. A
 * per-browser viewing preference, hence localStorage, read through
 * useSyncExternalStore so the server render and hydration agree.
 */
export function useTeamFoldersCollapsed() {
  const isCollapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggleCollapsed = useCallback(() => {
    cached = !getSnapshot();
    try {
      window.localStorage.setItem(STORAGE_KEY, String(cached));
    } catch {
      // Storage unavailable (private browsing etc.) — it still applies for
      // this page load via `cached`, it just isn't remembered.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return { isCollapsed, toggleCollapsed };
}
