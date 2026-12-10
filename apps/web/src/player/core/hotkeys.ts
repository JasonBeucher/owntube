/** What a key press asks the player to do. */
export type PlayerCommand =
  | { type: "toggle-play" }
  | { type: "seek-by"; seconds: number }
  | { type: "seek-to-fraction"; fraction: number }
  | { type: "volume-by"; delta: number }
  | { type: "toggle-mute" }
  | { type: "toggle-fullscreen" }
  | { type: "toggle-theater" }
  | { type: "toggle-captions" }
  | { type: "toggle-mini" }
  | { type: "rate-by"; delta: number }
  | { type: "frame-step"; direction: 1 | -1 }
  | { type: "next-video" };

export type KeyInput = {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
};

/** Typical frame length; the exact rate isn't exposed by media elements. */
const FRAME_SECONDS = 1 / 30;

/**
 * YouTube's watch-page shortcuts, so habits carry over: k or space to play,
 * j / l to jump 10 s, arrows for 5 s and volume, digits to jump to a tenth,
 * c captions, t theater, i mini player, f fullscreen, m mute, < > speed,
 * , . frame by frame, Shift+N next video. Modified presses belong to the
 * browser. Live streams have no fixed length to jump into.
 */
export function commandForKey(
  input: KeyInput,
  context: { isLive: boolean },
): PlayerCommand | null {
  if (input.ctrlKey || input.metaKey || input.altKey) return null;
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;

  if (input.shiftKey && key === "n") return { type: "next-video" };
  if (input.key === "<") return { type: "rate-by", delta: -0.25 };
  if (input.key === ">") return { type: "rate-by", delta: 0.25 };

  switch (key) {
    case " ":
    case "k":
      return { type: "toggle-play" };
    case "j":
      return { type: "seek-by", seconds: -10 };
    case "l":
      return { type: "seek-by", seconds: 10 };
    case "ArrowLeft":
      return { type: "seek-by", seconds: -5 };
    case "ArrowRight":
      return { type: "seek-by", seconds: 5 };
    case "ArrowUp":
      return { type: "volume-by", delta: 0.05 };
    case "ArrowDown":
      return { type: "volume-by", delta: -0.05 };
    case "m":
      return { type: "toggle-mute" };
    case "f":
      return { type: "toggle-fullscreen" };
    case "t":
      return { type: "toggle-theater" };
    case "c":
      return { type: "toggle-captions" };
    case "i":
      return { type: "toggle-mini" };
    case ",":
      return { type: "frame-step", direction: -1 };
    case ".":
      return { type: "frame-step", direction: 1 };
    case "Home":
      return context.isLive ? null : { type: "seek-to-fraction", fraction: 0 };
    case "End":
      return context.isLive ? null : { type: "seek-to-fraction", fraction: 1 };
  }
  if (/^[0-9]$/.test(key) && !context.isLive) {
    return { type: "seek-to-fraction", fraction: Number(key) / 10 };
  }
  return null;
}

/** Seconds one frame step moves; only meaningful while paused. */
export function frameStepSeconds(direction: 1 | -1): number {
  return direction * FRAME_SECONDS;
}

/** Playback speeds offered by the menu and reachable with < and >. */
export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function nextPlaybackRate(current: number, delta: number): number {
  const target = Math.round((current + delta) * 100) / 100;
  const min = PLAYBACK_RATES[0];
  const max = PLAYBACK_RATES[PLAYBACK_RATES.length - 1] ?? 2;
  return Math.min(max, Math.max(min, target));
}
