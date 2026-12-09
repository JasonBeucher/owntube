"use client";

export type WatchQueueItem = { href: string; title: string };

const WATCH_QUEUE_STORAGE_KEY = "ot:watch-queue";
const WATCH_HREF_PREFIX = "/watch/";

export function readWatchQueue(): WatchQueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCH_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is WatchQueueItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as { href?: unknown }).href === "string" &&
          typeof (item as { title?: unknown }).title === "string",
      )
      .slice(0, 100);
  } catch {
    return [];
  }
}

export function writeWatchQueue(items: WatchQueueItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WATCH_QUEUE_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("ot:watch-queue-updated"));
  } catch {}
}

/** Video id of a queued `/watch/<id>` href (query string ignored), or null. */
export function watchQueueItemVideoId(href: string): string | null {
  if (!href.startsWith(WATCH_HREF_PREFIX)) return null;
  const segment = href.slice(WATCH_HREF_PREFIX.length).split(/[/?#]/)[0];
  if (!segment) return null;
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** Queue without the entries that open `videoId`. */
export function withoutWatchQueueVideo(
  queue: WatchQueueItem[],
  videoId: string,
): WatchQueueItem[] {
  return queue.filter((item) => watchQueueItemVideoId(item.href) !== videoId);
}

/** Opening a video consumes its queue entries so "next" never replays it. */
export function consumeWatchQueueVideo(videoId: string): void {
  const queue = readWatchQueue();
  const remaining = withoutWatchQueueVideo(queue, videoId);
  if (remaining.length !== queue.length) writeWatchQueue(remaining);
}
