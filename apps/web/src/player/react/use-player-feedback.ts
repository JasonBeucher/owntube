"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** What the centre flash shows after a click or a key. */
export type BezelGlyph =
  | "play"
  | "pause"
  | "muted"
  | "volume-low"
  | "volume-high";

export type PlayerFeedback = {
  /** Icon that swells and fades in the middle of the picture. */
  bezel: { glyph: BezelGlyph; id: number } | null;
  /** Short text at the top: volume, speed, captions. */
  notice: { text: string; id: number } | null;
  /** Jump indicator on the side the video moved to. */
  seek: { direction: -1 | 1; total: number; id: number } | null;
};

const BEZEL_MS = 650;
const NOTICE_MS = 1_000;
const SEEK_MS = 800;

type Timers = Record<keyof PlayerFeedback, number | null>;

/**
 * The player's transient feedback, after YouTube's: a flash for play and
 * pause, a line of text for volume or speed, and a side indicator that adds
 * up repeated jumps in the same direction.
 */
export function usePlayerFeedback(): {
  feedback: PlayerFeedback;
  flashBezel: (glyph: BezelGlyph) => void;
  flashNotice: (text: string) => void;
  flashSeek: (seconds: number) => void;
} {
  const [feedback, setFeedback] = useState<PlayerFeedback>({
    bezel: null,
    notice: null,
    seek: null,
  });
  const counter = useRef(0);
  const timers = useRef<Timers>({ bezel: null, notice: null, seek: null });

  const schedule = useCallback((key: keyof PlayerFeedback, ms: number) => {
    const pending = timers.current[key];
    if (pending !== null) window.clearTimeout(pending);
    timers.current[key] = window.setTimeout(() => {
      timers.current[key] = null;
      setFeedback((current) => ({ ...current, [key]: null }));
    }, ms);
  }, []);

  const flashBezel = useCallback(
    (glyph: BezelGlyph) => {
      counter.current += 1;
      const id = counter.current;
      setFeedback((current) => ({ ...current, bezel: { glyph, id } }));
      schedule("bezel", BEZEL_MS);
    },
    [schedule],
  );

  const flashNotice = useCallback(
    (text: string) => {
      counter.current += 1;
      const id = counter.current;
      setFeedback((current) => ({ ...current, notice: { text, id } }));
      schedule("notice", NOTICE_MS);
    },
    [schedule],
  );

  const flashSeek = useCallback(
    (seconds: number) => {
      if (seconds === 0) return;
      const direction = seconds < 0 ? -1 : 1;
      counter.current += 1;
      const id = counter.current;
      setFeedback((current) => {
        const total =
          current.seek?.direction === direction
            ? current.seek.total + Math.abs(seconds)
            : Math.abs(seconds);
        return { ...current, seek: { direction, total, id } };
      });
      schedule("seek", SEEK_MS);
    },
    [schedule],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of Object.values(pending)) {
        if (timer !== null) window.clearTimeout(timer);
      }
    };
  }, []);

  return { feedback, flashBezel, flashNotice, flashSeek };
}
