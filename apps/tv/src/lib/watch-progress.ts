const COMPLETION_RATIO = 0.9;
/** History rejects durations above 24h. */
const MAX_SECONDS = 86_400;

const clamp = (value: number) =>
  Math.min(MAX_SECONDS, Math.max(0, Math.floor(value)));

/**
 * Wall-clock time spent playing. Sampled when playback starts or stops as
 * well as on saves, so each stretch counts with the state it really had.
 * Returns the total milliseconds played so far.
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
 * Position, length and completion for one history save. A live stream has no
 * length (the player reports its seekable window): it is saved with 0 and
 * never completed, as the web does.
 */
export function historyProgress({
  positionSeconds,
  durationSeconds,
  isLive,
}: {
  positionSeconds: number;
  durationSeconds: number;
  isLive: boolean;
}): {
  positionSeconds: number;
  videoDurationSeconds: number;
  completed: boolean;
} {
  const position = clamp(positionSeconds);
  const duration = isLive ? 0 : clamp(durationSeconds);
  return {
    positionSeconds: position,
    videoDurationSeconds: duration,
    completed: duration > 0 && position >= duration * COMPLETION_RATIO,
  };
}

export function playedSeconds(playedMs: number): number {
  return clamp(playedMs / 1000);
}
