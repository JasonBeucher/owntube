/** A video counts as watched once 90 % of it has played, as on the TV. */
const COMPLETION_RATIO = 0.9;
/** History rejects durations above 24 h. */
const MAX_SECONDS = 86_400;
/** Opening a video by mistake should not land in history. */
export const FIRST_REPORT_AFTER_MS = 5_000;
/** Steady cadence while playing; pauses, seeks and leaving flush sooner. */
export const REPORT_EVERY_MS = 15_000;

const clamp = (value: number) =>
  Math.min(MAX_SECONDS, Math.max(0, Math.floor(value)));

/**
 * Wall-clock time spent playing. Sample it whenever playback starts or
 * stops as well as on reports, so each stretch counts with the state it
 * really had. Returns the total milliseconds played so far.
 */
export function createPlayClock(
  startedAt: number,
  playing: boolean,
): (now: number, playing: boolean) => number {
  let playedMs = 0;
  let lastAt = startedAt;
  let wasPlaying = playing;
  return (now, isPlaying) => {
    if (wasPlaying) playedMs += Math.max(0, now - lastAt);
    lastAt = now;
    wasPlaying = isPlaying;
    return playedMs;
  };
}

/**
 * Position, length and completion for one history report. A live stream has
 * no length (the player only knows its seekable window): it is saved with 0
 * and never completed.
 */
export function historyProgress(input: {
  positionSeconds: number;
  durationSeconds: number;
  isLive: boolean;
}): {
  positionSeconds: number;
  videoDurationSeconds: number;
  completed: boolean;
} {
  const position = input.isLive ? 0 : clamp(input.positionSeconds);
  const duration = input.isLive ? 0 : clamp(input.durationSeconds);
  return {
    positionSeconds: position,
    videoDurationSeconds: duration,
    completed: duration > 0 && position >= duration * COMPLETION_RATIO,
  };
}

export function playedSeconds(playedMs: number): number {
  return clamp(playedMs / 1000);
}

/**
 * Why a report is being considered. `tick` is the steady timer; the others
 * flush at moments where the saved position would otherwise go stale.
 */
export type ReportReason =
  | "tick"
  | "pause"
  | "seeked"
  | "ended"
  | "hidden"
  | "leave";

/**
 * Whether to send a history report now. Nothing is sent before the first
 * five seconds of real playback; after that, timers report every fifteen
 * seconds of play and every other reason reports right away.
 */
export function shouldReport(input: {
  reason: ReportReason;
  playedMs: number;
  lastReportPlayedMs: number | null;
}): boolean {
  if (input.playedMs < FIRST_REPORT_AFTER_MS) return false;
  if (input.lastReportPlayedMs === null) return true;
  if (input.reason !== "tick") return true;
  return input.playedMs - input.lastReportPlayedMs >= REPORT_EVERY_MS;
}
