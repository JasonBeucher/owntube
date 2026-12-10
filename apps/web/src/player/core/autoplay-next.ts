import { nextInQueue, type QueueItem } from "@/player/core/watch-queue";

/** The ring on the end screen counts this long before the next video plays. */
export const AUTOPLAY_COUNTDOWN_SECONDS = 8;
/** Alternatives shown beside (or instead of) the next video. */
const ALTERNATIVES = 4;

export type EndScreenVideo = { videoId: string; title: string };

/**
 * What the end screen offers. `next` plays when the countdown ends, and
 * only the viewer's own queue plays on its own:
 * a related video starting unasked is how a feed takes over an evening.
 * Related videos are offered as alternatives, minus the current one, the
 * queued next one and those already watched.
 */
export function endScreen<T extends EndScreenVideo>(input: {
  currentVideoId: string;
  queue: readonly QueueItem[];
  related: readonly T[];
  watchedIds: ReadonlySet<string>;
}): { next: QueueItem | null; alternatives: T[] } {
  const next = nextInQueue(input.queue, input.currentVideoId);
  const alternatives = input.related
    .filter(
      (video) =>
        video.videoId !== input.currentVideoId &&
        video.videoId !== next?.videoId &&
        !input.watchedIds.has(video.videoId),
    )
    .slice(0, ALTERNATIVES);
  return { next, alternatives };
}

/**
 * Whether the end screen shows at all. Live streams end on their own,
 * Shorts loop, and the mini player stays compact.
 */
export function showsEndScreen(input: {
  isLive: boolean;
  purpose: "watch" | "short" | "preview";
  inMini: boolean;
}): boolean {
  return !input.isLive && input.purpose === "watch" && !input.inMini;
}

/** 0..1 of the countdown ring after `elapsedMs`. */
export function countdownProgress(elapsedMs: number): number {
  const total = AUTOPLAY_COUNTDOWN_SECONDS * 1000;
  return Math.min(1, Math.max(0, elapsedMs / total));
}
