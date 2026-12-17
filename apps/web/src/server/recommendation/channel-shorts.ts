import { preferShortVideoThumbnailUrl } from "@/lib/video-thumbnail-url";
import type { AppDb } from "@/server/db/client";
import { rememberOriginalTitles } from "@/server/services/original-titles";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import {
  type ChannelRssEntry,
  fetchChannelShortsRss,
} from "@/server/subscriptions/channel-rss";

/**
 * A channel's latest Shorts, from the RSS feed of its Shorts playlist: one
 * light request with the original titles, dates and views. The Shorts tab of
 * a channel page needs a working Piped (Invidious fails to parse it), costs
 * two upstream requests per channel and comes without dates.
 */

/** A channel's Shorts are read again after this long. */
const FRESH_MS = 30 * 60_000;
/** A channel without Shorts rarely starts posting some. */
const EMPTY_FRESH_MS = 6 * 60 * 60_000;
/** After a failed request, the last known list serves this long. */
const FAILED_RETRY_MS = 5 * 60_000;
/** The Shorts page waits on a cold cache, so a slow feed is given up early. */
const REQUEST_TIMEOUT_MS = 3_000;
const CACHE_MAX_CHANNELS = 2_000;

type CachedShorts = { videos: UnifiedVideo[]; freshUntil: number };

const cache = new Map<string, CachedShorts>();
const inFlight = new Map<string, Promise<UnifiedVideo[]>>();

export function shortsFromRssEntries(
  entries: readonly ChannelRssEntry[],
): UnifiedVideo[] {
  return entries.map((entry) => ({
    ...entry.video,
    thumbnailUrl:
      preferShortVideoThumbnailUrl(undefined, entry.video.videoId) ??
      entry.video.thumbnailUrl,
    viewCount: entry.viewCount,
    isShort: true,
  }));
}

function store(channelId: string, entry: CachedShorts): void {
  if (!cache.has(channelId) && cache.size >= CACHE_MAX_CHANNELS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(channelId, entry);
}

function refresh(db: AppDb, channelId: string): Promise<UnifiedVideo[]> {
  const pending = inFlight.get(channelId);
  if (pending) return pending;
  const task = (async () => {
    const entries = await fetchChannelShortsRss(channelId, REQUEST_TIMEOUT_MS);
    if (entries === null) {
      const videos = cache.get(channelId)?.videos ?? [];
      store(channelId, { videos, freshUntil: Date.now() + FAILED_RETRY_MS });
      return videos;
    }
    if (entries.length > 0) {
      rememberOriginalTitles(
        db,
        entries.map((entry) => ({
          videoId: entry.video.videoId,
          title: entry.video.title,
        })),
      );
    }
    const videos = shortsFromRssEntries(entries);
    store(channelId, {
      videos,
      freshUntil: Date.now() + (videos.length > 0 ? FRESH_MS : EMPTY_FRESH_MS),
    });
    return videos;
  })().finally(() => {
    inFlight.delete(channelId);
  });
  inFlight.set(channelId, task);
  return task;
}

/**
 * Newest first. An expired list is served as it is while it reloads in the
 * background, so only a channel never read before makes the caller wait.
 */
export async function latestChannelShorts(
  db: AppDb,
  channelId: string,
): Promise<UnifiedVideo[]> {
  const hit = cache.get(channelId);
  if (!hit) return refresh(db, channelId);
  if (hit.freshUntil <= Date.now()) {
    void refresh(db, channelId).catch(() => {});
  }
  return hit.videos;
}

export function clearChannelShortsCacheForTests(): void {
  cache.clear();
  inFlight.clear();
}
