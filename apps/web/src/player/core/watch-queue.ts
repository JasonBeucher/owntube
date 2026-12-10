/** A video waiting in the viewer's "play next" queue. */
export type QueueItem = {
  videoId: string;
  title: string;
  channelName: string | null;
  durationSeconds: number | null;
};

/** The queue keeps the next hundred videos; older additions fall off. */
const MAX_ITEMS = 100;
const WATCH_HREF = /^\/watch\/([^/?#]+)/;

function videoIdFromHref(href: string): string | null {
  const segment = WATCH_HREF.exec(href)?.[1];
  if (!segment) return null;
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function itemFrom(value: unknown): QueueItem | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.title !== "string") return null;
  // Queues saved by the previous player stored `{ href, title }`.
  const videoId =
    typeof raw.videoId === "string"
      ? raw.videoId
      : typeof raw.href === "string"
        ? videoIdFromHref(raw.href)
        : null;
  if (!videoId) return null;
  return {
    videoId,
    title: raw.title,
    channelName: typeof raw.channelName === "string" ? raw.channelName : null,
    durationSeconds:
      typeof raw.durationSeconds === "number" ? raw.durationSeconds : null,
  };
}

/** Reads a stored queue, dropping anything malformed or repeated. */
export function parseStoredQueue(raw: unknown): QueueItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const items: QueueItem[] = [];
  for (const value of raw) {
    const item = itemFrom(value);
    if (!item || seen.has(item.videoId)) continue;
    seen.add(item.videoId);
    items.push(item);
    if (items.length === MAX_ITEMS) break;
  }
  return items;
}

/** Adds a video at the end; a video already queued keeps its place. */
export function enqueue(
  queue: readonly QueueItem[],
  item: QueueItem,
): QueueItem[] {
  const alreadyQueued = queue.some((queued) => queued.videoId === item.videoId);
  if (alreadyQueued) return [...queue];
  return [...queue, item].slice(-MAX_ITEMS);
}

/** Adds a video at the front, moving it there if it was already queued. */
export function playNext(
  queue: readonly QueueItem[],
  item: QueueItem,
): QueueItem[] {
  return [item, ...withoutVideo(queue, item.videoId)].slice(0, MAX_ITEMS);
}

export function withoutVideo(
  queue: readonly QueueItem[],
  videoId: string,
): QueueItem[] {
  return queue.filter((item) => item.videoId !== videoId);
}

/** The video to play after `currentVideoId`, never the current one again. */
export function nextInQueue(
  queue: readonly QueueItem[],
  currentVideoId: string,
): QueueItem | null {
  return queue.find((item) => item.videoId !== currentVideoId) ?? null;
}
