"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "owntube:theater";
const listeners = new Set<() => void>();
/** Kept in memory too, for browsers that refuse localStorage. */
let memory: boolean | null = null;

function read(): boolean | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === null ? memory : value === "1";
  } catch {
    return memory;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Theater mode: the player fills the viewport height instead of leaving
 * the title in view. The viewer's last choice wins over the account
 * default, and every open player follows a change.
 */
export function useTheater(accountDefault: boolean): [boolean, () => void] {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const theater = stored ?? accountDefault;
  const toggle = useCallback(() => {
    memory = !theater;
    try {
      window.localStorage.setItem(KEY, memory ? "1" : "0");
    } catch {
      /* private mode: the in-memory value lasts until reload */
    }
    for (const listener of listeners) listener();
  }, [theater]);
  return [theater, toggle];
}
