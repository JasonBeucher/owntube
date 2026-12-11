"use client";

import { useCallback, useEffect, useState } from "react";
import { SHORTS_POOL_SIZE } from "@/player/core/shorts-feed";
import {
  createPlayerEngine,
  type PlayerEngine,
} from "@/player/engine/create-player-engine";
import {
  browserEngineDeps,
  playbackEnvironment,
  reportToHistory,
} from "@/player/react/browser-deps";

/** Whether Shorts play muted; kept for the tab's life so the choice holds between visits. */
let shortsMuted = true;

/**
 * The Shorts page's own engines: three, so the next short preloads while
 * the active one plays and the previous one keeps its place; one on iOS,
 * which unlocks sound element by element. They live as long as the page
 * and share one mute switch. Shorts start muted, which every browser lets
 * play on its own; once the viewer turns the sound on, it stays on.
 */
export function useShortsPlayers(signedIn: boolean) {
  const [engines, setEngines] = useState<PlayerEngine[]>([]);
  const [muted, setMutedState] = useState(shortsMuted);

  useEffect(() => {
    const size = playbackEnvironment().isIos ? 1 : SHORTS_POOL_SIZE;
    const pool = Array.from({ length: size }, () =>
      createPlayerEngine(browserEngineDeps()),
    );
    setEngines(pool);
    return () => {
      for (const engine of pool) engine.destroy();
    };
  }, []);

  useEffect(() => {
    for (const engine of engines) {
      engine.setReporter(signedIn ? reportToHistory : null);
    }
  }, [engines, signedIn]);

  useEffect(() => {
    for (const engine of engines) engine.setMuted(muted);
  }, [engines, muted]);

  const setMuted = useCallback((next: boolean) => {
    shortsMuted = next;
    setMutedState(next);
  }, []);

  return { engines, muted, setMuted };
}
