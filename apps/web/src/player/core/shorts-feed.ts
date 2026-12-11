import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Engines in the Shorts pool: the previous short, the active one, the next one preloading. */
export const SHORTS_POOL_SIZE = 3;
/** Ask for more once the viewer is this close to the end of the list. */
const LOAD_AHEAD = 4;
/** Keep fetching until the list holds at least this many shorts. */
const PREFILL = 10;
/** Pages in a row that bring nothing new before seen shorts are let back in. */
const RECYCLE_AFTER_EMPTY = 2;
/** Pages in a row that bring nothing new before the feed stops asking. */
const GIVE_UP_AFTER_EMPTY = 5;

/**
 * Drops shorts the viewer has seen, except `keepVideoId`: a shared link to
 * a short opens it even when it was already watched.
 */
export function withoutSeen(
  videos: readonly UnifiedVideo[],
  seen: ReadonlySet<string>,
  keepVideoId?: string,
): UnifiedVideo[] {
  return videos.filter(
    (video) => video.videoId === keepVideoId || !seen.has(video.videoId),
  );
}

/**
 * Adds a page to the end of the list. Shorts already in the list are never
 * repeated, and nothing is ever removed, so the scroll position holds.
 * `skip` drops seen shorts; null lets them back in once the feed runs dry.
 */
export function appendShorts(
  items: readonly UnifiedVideo[],
  page: readonly UnifiedVideo[],
  skip: ReadonlySet<string> | null,
): { items: UnifiedVideo[]; added: number } {
  const present = new Set(items.map((video) => video.videoId));
  const added: UnifiedVideo[] = [];
  for (const video of page) {
    if (present.has(video.videoId)) continue;
    if (skip?.has(video.videoId)) continue;
    present.add(video.videoId);
    added.push(video);
  }
  return { items: [...items, ...added], added: added.length };
}

export type FeedPaging = {
  /** Pages in a row that added nothing. */
  emptyPages: number;
  /** Seen shorts are accepted again, so the feed never dead-ends. */
  recycle: boolean;
  /** The feed stopped asking after too many empty pages. */
  exhausted: boolean;
};

export const INITIAL_PAGING: FeedPaging = {
  emptyPages: 0,
  recycle: false,
  exhausted: false,
};

/** Paging after a page came back with `added` new shorts. */
export function afterPage(paging: FeedPaging, added: number): FeedPaging {
  if (added > 0) return { ...paging, emptyPages: 0, exhausted: false };
  const emptyPages = paging.emptyPages + 1;
  return {
    emptyPages,
    recycle: paging.recycle || emptyPages >= RECYCLE_AFTER_EMPTY,
    exhausted: emptyPages >= GIVE_UP_AFTER_EMPTY,
  };
}

/** Whether the list needs another page now. */
export function needsMore({
  activeIndex,
  count,
  paging,
  hasMore,
}: {
  activeIndex: number;
  count: number;
  paging: FeedPaging;
  hasMore: boolean;
}): boolean {
  if (!hasMore || paging.exhausted) return false;
  return count < PREFILL || activeIndex >= count - LOAD_AHEAD;
}

/** The slide under the scroll position, snapped to the nearest one. */
export function activeIndexFromScroll(
  scrollTop: number,
  slideHeight: number,
  count: number,
): number {
  if (slideHeight <= 0 || count === 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollTop / slideHeight)));
}

export type ShortRole = "previous" | "active" | "next";

/**
 * Which engine a slide plays on, if any. Short `i` always uses engine
 * `i % poolSize`, so the next short is already loaded in its own engine
 * when it becomes active, and the previous one keeps its place. A pool of
 * one (iOS, which unlocks sound per element) only plays the active short.
 */
export function shortSlot(
  index: number,
  activeIndex: number,
  poolSize: number,
): { engine: number; role: ShortRole } | null {
  const offset = index - activeIndex;
  if (offset === 0) return { engine: index % poolSize, role: "active" };
  if (poolSize < SHORTS_POOL_SIZE) return null;
  if (offset === 1) return { engine: index % poolSize, role: "next" };
  if (offset === -1) return { engine: index % poolSize, role: "previous" };
  return null;
}

export type ShortsCommand = "previous" | "next" | "toggle-play" | "toggle-mute";

/** Keyboard shortcuts on the Shorts page: arrows browse instead of seeking. */
export function shortsCommandForKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): ShortsCommand | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key) {
    case "ArrowUp":
    case "PageUp":
      return "previous";
    case "ArrowDown":
    case "PageDown":
      return "next";
    case " ":
    case "k":
    case "K":
      return "toggle-play";
    case "m":
    case "M":
      return "toggle-mute";
    default:
      return null;
  }
}
