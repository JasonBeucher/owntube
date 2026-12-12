/**
 * Presses on the watch player's picture, as on YouTube. A press held while
 * a video plays doubles its speed until release. On a touch screen a tap
 * shows or hides the controls, and taps in quick succession on the left or
 * right side jump back or forward ten seconds each.
 */

/** A press held this long while playing switches to the boost rate. */
export const HOLD_TO_BOOST_MS = 450;
/** Speed while the press is held. */
export const BOOST_RATE = 2;
/** A pointer that travels further than this is a drag or a scroll, not a press. */
export const PRESS_SLOP_PX = 12;
/** A second tap closer than this to the first one makes a double tap. */
export const DOUBLE_TAP_MS = 320;
/** Once a streak has jumped, a further tap within this keeps it going. */
export const SEEK_STREAK_MS = 700;
/** Each tap of a double tap jumps this far. */
export const TAP_SEEK_SECONDS = 10;

export type TapZone = "back" | "middle" | "forward";

/** The outer 35 % on each side seek; the middle only shows or hides the controls. */
export function tapZone(fraction: number): TapZone {
  if (fraction < 0.35) return "back";
  if (fraction > 0.65) return "forward";
  return "middle";
}

export type TapStreak = { at: number; zone: TapZone; seeks: number };

export type TapOutcome =
  | { type: "toggle-controls" }
  | {
      type: "seek";
      /** Signed jump for this tap. */
      seconds: number;
      /** Seconds jumped by the whole streak, for the indicator. */
      total: number;
    };

/**
 * What a tap does, given the one before it. The first tap of a streak
 * toggles the controls at once, so a single tap never waits; the next taps
 * on the same side seek. Live streams have nothing to seek into.
 */
export function classifyTap(
  previous: TapStreak | null,
  tap: { at: number; zone: TapZone },
  options: { canSeek: boolean },
): { outcome: TapOutcome; streak: TapStreak } {
  const continues =
    previous !== null &&
    options.canSeek &&
    tap.zone !== "middle" &&
    tap.zone === previous.zone &&
    tap.at - previous.at <=
      (previous.seeks > 0 ? SEEK_STREAK_MS : DOUBLE_TAP_MS);
  if (!continues) {
    return {
      outcome: { type: "toggle-controls" },
      streak: { at: tap.at, zone: tap.zone, seeks: 0 },
    };
  }
  const seeks = previous.seeks + 1;
  const direction = tap.zone === "back" ? -1 : 1;
  return {
    outcome: {
      type: "seek",
      seconds: direction * TAP_SEEK_SECONDS,
      total: seeks * TAP_SEEK_SECONDS,
    },
    streak: { at: tap.at, zone: tap.zone, seeks },
  };
}

/** Whether a held press may speed the video up. */
export function canBoost(input: {
  playing: boolean;
  isLive: boolean;
}): boolean {
  return input.playing && !input.isLive;
}
