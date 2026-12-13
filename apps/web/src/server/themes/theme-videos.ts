import { stripRestrictedListVideos } from "@/lib/feed-exclude-restricted";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { AppDb } from "@/server/db/client";
import { watchedVideoIds } from "@/server/recommendation/watched-videos";
import { readCachedChannelFirstPage } from "@/server/services/proxy";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { getUserSettings } from "@/server/settings/profile";
import { fetchChannelRss } from "@/server/subscriptions/channel-rss";
import {
  pickHomeThemes,
  rankThemes,
  themeRowScore,
  themeWeights,
} from "@/server/themes/ranking";
import {
  readThemeRowsCache,
  writeThemeRowsCache,
} from "@/server/themes/rows-cache";
import {
  type ChannelThemeRow,
  channelWatchWeights,
  listSubscribedChannels,
  listUserThemes,
  nowUnix,
  readChannelThemes,
  type ThemeRow,
} from "@/server/themes/store";

/**
 * Latest videos of the channels of a theme. The subscriptions feed merges
 * channel pages for every subscription, too heavy to run once per theme, so
 * rows read a recent cached channel page when there is one (it has durations
 * and views), else the channel's RSS feed (one light request, Shorts dropped).
 */

const CACHED_PAGE_MAX_AGE_SEC = 2 * 3600;
const RSS_CACHE_TTL_MS = 15 * 60_000;
const RSS_CACHE_MAX_CHANNELS = 2000;
const FETCH_CONCURRENCY = 8;

const rssCache = new Map<
  string,
  { expiresAt: number; videos: UnifiedVideo[] }
>();

export async function latestLongVideos(
  db: AppDb,
  channelId: string,
): Promise<UnifiedVideo[]> {
  const cached = readCachedChannelFirstPage(db, channelId);
  if (
    cached &&
    cached.page.videos.length > 0 &&
    nowUnix() - cached.fetchedAt <= CACHED_PAGE_MAX_AGE_SEC
  ) {
    return cached.page.videos;
  }
  const hit = rssCache.get(channelId);
  if (hit && hit.expiresAt > Date.now()) return hit.videos;
  const entries = await fetchChannelRss(channelId);
  const fromRss = entries
    .filter((entry) => !entry.isShort)
    .map((entry) => ({ ...entry.video, viewCount: entry.viewCount }));
  const videos = fromRss.length > 0 ? fromRss : (cached?.page.videos ?? []);
  if (rssCache.size >= RSS_CACHE_MAX_CHANNELS) {
    const oldest = rssCache.keys().next().value;
    if (oldest) rssCache.delete(oldest);
  }
  rssCache.set(channelId, { expiresAt: Date.now() + RSS_CACHE_TTL_MS, videos });
  return videos;
}

/**
 * `newest`: by date alone (the theme page, "Latest videos"). `weighted`: by
 * `themeRowScore`, the channels the user watches most first (home rows).
 */
export type ThemeRowOrder = "newest" | "weighted";

/** In a weighted row, a channel's second video counts half: rows mix channels. */
const REPEAT_CHANNEL_SHARE = 0.5;

/**
 * One row from the latest videos of each channel (channels in priority order,
 * each list newest first): at most `perChannel` per channel, excluded and
 * upcoming videos skipped, then the first `limit` in the requested order.
 */
export function mergeThemeRow(
  channels: readonly { weight: number; videos: readonly UnifiedVideo[] }[],
  options: {
    perChannel: number;
    limit: number;
    exclude: ReadonlySet<string>;
    order: ThemeRowOrder;
    nowSec: number;
  },
): UnifiedVideo[] {
  const picked: { video: UnifiedVideo; score: number }[] = [];
  const seen = new Set<string>();
  for (const channel of channels) {
    let taken = 0;
    for (const video of channel.videos) {
      if (taken >= options.perChannel) break;
      if (
        options.exclude.has(video.videoId) ||
        seen.has(video.videoId) ||
        video.isUpcoming
      ) {
        continue;
      }
      seen.add(video.videoId);
      const score =
        options.order === "newest"
          ? (video.publishedAt ?? 0)
          : themeRowScore(channel.weight, video.publishedAt, options.nowSec) *
            REPEAT_CHANNEL_SHARE ** taken;
      picked.push({ video, score });
      taken++;
    }
  }
  return picked
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit)
    .map((entry) => entry.video);
}

/** Channels of a theme, primary ones first, each group by watch weight. */
function channelsOfTheme(
  themeId: number,
  assignments: readonly ChannelThemeRow[],
  weights: ReadonlyMap<string, number>,
  max: number,
): string[] {
  const byWeight = (a: string, b: string) =>
    (weights.get(b) ?? 0) - (weights.get(a) ?? 0);
  const primary = assignments
    .filter((row) => row.themeId === themeId)
    .map((row) => row.channelId)
    .sort(byWeight);
  const secondary = assignments
    .filter(
      (row) => row.secondaryThemeId === themeId && row.themeId !== themeId,
    )
    .map((row) => row.channelId)
    .sort(byWeight);
  return [...primary, ...secondary].slice(0, max);
}

export type ThemeVideosRow = {
  theme: { id: number; name: string };
  videos: UnifiedVideo[];
};

type RowShape = {
  channelsPerTheme: number;
  perChannel: number;
  limit: number;
  order: ThemeRowOrder;
};

async function buildRows(
  db: AppDb,
  userId: number,
  themesToShow: readonly ThemeRow[],
  assignments: readonly ChannelThemeRow[],
  weights: ReadonlyMap<string, number>,
  shape: RowShape,
): Promise<ThemeVideosRow[]> {
  const channelLists = themesToShow.map((theme) =>
    channelsOfTheme(theme.id, assignments, weights, shape.channelsPerTheme),
  );
  const channelIds = [...new Set(channelLists.flat())];
  const fetched = await mapWithConcurrency(
    channelIds,
    FETCH_CONCURRENCY,
    (id) => latestLongVideos(db, id),
  );
  const hideRestricted = getUserSettings(db, userId).hideRestrictedVideos;
  const videosByChannel = new Map(
    channelIds.map((id, index) => {
      const videos = fetched[index] ?? [];
      return [id, hideRestricted ? stripRestrictedListVideos(videos) : videos];
    }),
  );
  const watched = watchedVideoIds(
    db,
    userId,
    [...videosByChannel.values()].flat().map((video) => video.videoId),
  );
  const nowSec = nowUnix();
  return themesToShow
    .map((theme, index) => ({
      theme: { id: theme.id, name: theme.name },
      videos: mergeThemeRow(
        (channelLists[index] ?? []).map((id) => ({
          weight: weights.get(id) ?? 0,
          videos: videosByChannel.get(id) ?? [],
        })),
        {
          perChannel: shape.perChannel,
          limit: shape.limit,
          exclude: watched,
          order: shape.order,
          nowSec,
        },
      ),
    }))
    .filter((row) => row.videos.length > 0);
}

/** Classifications of the channels the user is still subscribed to. */
export function subscribedAssignments(
  db: AppDb,
  userId: number,
): ChannelThemeRow[] {
  const subscribed = new Set(
    listSubscribedChannels(db, userId).map((channel) => channel.channelId),
  );
  return readChannelThemes(db, userId).filter((row) =>
    subscribed.has(row.channelId),
  );
}

const HOME_ROW_SHAPE: Omit<RowShape, "limit"> = {
  channelsPerTheme: 24,
  perChannel: 2,
  order: "weighted",
};
const THEME_PAGE_SHAPE: RowShape = {
  channelsPerTheme: 120,
  perChannel: 4,
  limit: 60,
  order: "newest",
};

/** Home rows: the user's top themes with their latest videos. */
export async function buildHomeThemeRows(
  db: AppDb,
  userId: number,
  options: { limitThemes: number; perRow: number },
): Promise<ThemeVideosRow[]> {
  const cacheName = `home:${options.limitThemes}:${options.perRow}`;
  const cached = readThemeRowsCache<ThemeVideosRow[]>(userId, cacheName);
  if (cached) return cached;
  const themeRows = listUserThemes(db, userId);
  if (themeRows.length === 0) return [];
  const assignments = subscribedAssignments(db, userId);
  const weights = channelWatchWeights(db, userId, nowUnix());
  const shown = pickHomeThemes(
    rankThemes(themeRows, themeWeights(assignments, weights)),
    options.limitThemes,
  );
  const rows = await buildRows(db, userId, shown, assignments, weights, {
    ...HOME_ROW_SHAPE,
    limit: options.perRow,
  });
  writeThemeRowsCache(userId, cacheName, rows);
  return rows;
}

/** Page of one theme: more channels and more videos per channel. */
export async function buildThemeFeed(
  db: AppDb,
  userId: number,
  theme: ThemeRow,
): Promise<UnifiedVideo[]> {
  const cacheName = `theme:${theme.id}`;
  const cached = readThemeRowsCache<UnifiedVideo[]>(userId, cacheName);
  if (cached) return cached;
  const assignments = subscribedAssignments(db, userId);
  const weights = channelWatchWeights(db, userId, nowUnix());
  const [row] = await buildRows(
    db,
    userId,
    [theme],
    assignments,
    weights,
    THEME_PAGE_SHAPE,
  );
  const videos = row?.videos ?? [];
  writeThemeRowsCache(userId, cacheName, videos);
  return videos;
}
