import type { ResumeEntry } from "@/server/playback/plan.types";

/** Below or above these, starting over is what the viewer wants. */
const RESUME_MIN_SECONDS = 20;
const RESUME_TAIL_SECONDS = 25;

/** Where playback should resume from a history entry, or 0 to start over. */
export function resumeStart(entry: ResumeEntry | null | undefined): number {
  if (!entry || entry.completed) return 0;
  const { positionSeconds, videoDurationSeconds } = entry;
  if (positionSeconds < RESUME_MIN_SECONDS) return 0;
  if (
    videoDurationSeconds > 0 &&
    positionSeconds > videoDurationSeconds - RESUME_TAIL_SECONDS
  ) {
    return 0;
  }
  return positionSeconds;
}

/** 0..1 for a card's progress bar, or null when there is nothing worth drawing. */
export function resumeFraction(
  entry: ResumeEntry | null | undefined,
): number | null {
  if (!entry) return null;
  if (entry.completed) return 1;
  if (entry.videoDurationSeconds <= 0) return null;
  const fraction = entry.positionSeconds / entry.videoDurationSeconds;
  return fraction >= 0.02 ? Math.min(1, fraction) : null;
}

/**
 * First position of a session. A `?t=` link is an explicit request and wins
 * over the saved resume point; live streams always join at the live edge.
 */
export function initialPosition(input: {
  isLive: boolean;
  startParam: number | null;
  resume: ResumeEntry | null;
}): number {
  if (input.isLive) return 0;
  if (input.startParam !== null) return Math.max(0, input.startParam);
  return resumeStart(input.resume);
}
