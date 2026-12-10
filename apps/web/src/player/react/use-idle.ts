"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Controls fade out after this long without the pointer moving. */
export const CONTROLS_IDLE_MS = 3_000;

/**
 * True once the viewer has left the player alone for a while. `wake` is
 * called on pointer and keyboard activity; `hold` keeps the controls up
 * (paused, a menu open, focus inside the bar).
 */
export function useIdle(hold: boolean): {
  idle: boolean;
  wake: () => void;
  /** Hides the controls right away (a tap on a touch screen). */
  sleep: () => void;
} {
  const [idle, setIdle] = useState(false);
  const timer = useRef<number | null>(null);

  const wake = useCallback(() => {
    setIdle(false);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = hold
      ? null
      : window.setTimeout(() => setIdle(true), CONTROLS_IDLE_MS);
  }, [hold]);

  const sleep = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setIdle(true);
  }, []);

  useEffect(() => {
    wake();
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [wake]);

  return { idle: idle && !hold, wake, sleep };
}
