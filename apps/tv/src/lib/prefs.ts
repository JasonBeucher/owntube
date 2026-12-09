import { useSyncExternalStore } from "react";
import { readJson, writeJson } from "@/lib/storage";

/**
 * Device-local playback preferences. Server settings cover quality and
 * SponsorBlock; these have no server field and are per-TV anyway (a living-room
 * TV and a bedroom box rarely want the same captions or speed).
 */
export type Prefs = {
  autoplay: boolean;
  playbackSpeed: number;
  /** Caption language code to enable automatically, or null for off. */
  captionsLanguage: string | null;
  recentSearches: string[];
};

/** Offered by both Settings and the player. */
export const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const PREFS_KEY = "owntube.tv-prefs";
const MAX_RECENT_SEARCHES = 10;

const defaults: Prefs = {
  autoplay: true,
  playbackSpeed: 1,
  captionsLanguage: null,
  recentSearches: [],
};

let prefs: Prefs = defaults;
const listeners = new Set<() => void>();

export async function loadPrefs(): Promise<void> {
  prefs = { ...defaults, ...(await readJson<Partial<Prefs>>(PREFS_KEY, {})) };
  for (const listener of listeners) listener();
}

export function updatePrefs(patch: Partial<Prefs>): void {
  prefs = { ...prefs, ...patch };
  for (const listener of listeners) listener();
  writeJson(PREFS_KEY, prefs).catch(() => undefined);
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => prefs,
  );
}

/** Most recent first, case-insensitive dedupe. */
export function rememberSearch(term: string): void {
  const trimmed = term.trim().slice(0, 80);
  if (!trimmed) return;
  updatePrefs({
    recentSearches: [
      trimmed,
      ...prefs.recentSearches.filter(
        (item) => item.toLowerCase() !== trimmed.toLowerCase(),
      ),
    ].slice(0, MAX_RECENT_SEARCHES),
  });
}
