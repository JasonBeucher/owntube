import { stripRestrictedListVideos } from "@/lib/feed-exclude-restricted";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { AppDb } from "@/server/db/client";
import { watchedVideoIds } from "@/server/recommendation/watched-videos";
import { readCachedChannelFirstPage } from "@/server/services/proxy";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { getUserSettings } from "@/server/settings/profile";
import { fetchChannelRss } from "@/server/subscriptions/channel-rss";
import {
  isRegularChannel,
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
  dislikedVideoIds,
  listSubscribedChannels,
  listUserThemes,
  nowUnix,
  readChannelThemes,
  type ThemeRow,
} from "@/server/themes/store";
import {
  isRecentSuggestion,
  rememberThemeVideos,
  sortedVideoThemes,
  videosSortedInto,
} from "@/server/themes/video-themes";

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
  options: { maxPageAgeSec?: number } = {},
): Promise<UnifiedVideo[]> {
  const cached = readCachedChannelFirstPage(db, channelId);
  if (
    cached &&
    cached.page.videos.length > 0 &&
    nowUnix() - cached.fetchedAt <=
      (options.maxPageAgeSec ?? CACHED_PAGE_MAX_AGE_SEC)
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
 * upcoming videos skipped, then the first `limit` in the requested order. A
 * weighted row puts the channels the user watches regularly first.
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
  const picked: { video: UnifiedVideo; regular: boolean; score: number }[] = [];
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
      picked.push({
        video,
        regular:
          options.order === "weighted" && isRegularChannel(channel.weight),
        score,
      });
      taken++;
    }
  }
  return picked
    .sort((a, b) => Number(b.regular) - Number(a.regular) || b.score - a.score)
    .slice(0, options.limit)
    .map((entry) => entry.video);
}

/**
 * At most this share of a row goes to videos of channels the user doesn't
 * follow, published within `SUGGESTION_MAX_AGE_SEC`.
 */
const SUGGESTION_SHARE = 0.25;
/** In a weighted row, a suggestion takes every n-th place. */
const SUGGESTION_EVERY = 4;

/**
 * Places the suggestions among the user's own videos: by date in a "newest"
 * row, every fourth place in a weighted one (their channels have no watch
 * weight, so a score would always put them last).
 */
export function mixSuggestions(
  own: readonly UnifiedVideo[],
  suggestions: readonly UnifiedVideo[],
  limit: number,
  order: ThemeRowOrder,
): UnifiedVideo[] {
  if (order === "newest") {
    return [...own, ...suggestions]
      .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
      .slice(0, limit);
  }
  const out: UnifiedVideo[] = [];
  let ownIndex = 0;
  let suggestionIndex = 0;
  while (out.length < limit) {
    const suggestionTurn = (out.length + 1) % SUGGESTION_EVERY === 0;
    const next =
      (suggestionTurn ? suggestions[suggestionIndex] : own[ownIndex]) ??
      own[ownIndex] ??
      suggestions[suggestionIndex];
    if (!next) break;
    if (next === own[ownIndex]) ownIndex++;
    else suggestionIndex++;
    out.push(next);
  }
  return out;
}

function withoutReason(video: UnifiedVideo): UnifiedVideo {
  const { recommendationReason: _reason, ...rest } = video;
  return rest;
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

/**
 * Rows of themes. Each video goes where the LLM sorted it: the latest videos
 * of the theme's channels stay unless sorted elsewhere (an unsorted one
 * follows its channel), and videos sorted into the theme from other channels
 * join: the user's other subscriptions as their own, the rest (recommended
 * or discovered) as suggestions, a quarter of the row at most.
 */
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
  const settings = getUserSettings(db, userId);
  const visible = (videos: readonly UnifiedVideo[]) =>
    settings.hideRestrictedVideos
      ? stripRestrictedListVideos([...videos])
      : [...videos];
  const videosByChannel = new Map(
    channelIds.map((id, index) => [id, visible(fetched[index] ?? [])]),
  );
  const fetchedVideos = [...videosByChannel.values()].flat();
  rememberThemeVideos(db, userId, fetchedVideos);

  const sortedTheme = sortedVideoThemes(
    db,
    userId,
    fetchedVideos.map((video) => video.videoId),
  );
  // The background scan notes videos before the restricted ones are hidden.
  const sortedEntries = videosSortedInto(
    db,
    userId,
    themesToShow.map((theme) => theme.id),
  );
  const shownIds = new Set(
    visible(sortedEntries.map((entry) => entry.video)).map(
      (video) => video.videoId,
    ),
  );
  const sortedInto = sortedEntries.filter((entry) =>
    shownIds.has(entry.video.videoId),
  );
  const subscribed = new Set(
    listSubscribedChannels(db, userId).map((channel) => channel.channelId),
  );
  const blocked = new Set(settings.blockedRecommendationChannels);
  const candidateIds = [
    ...fetchedVideos.map((video) => video.videoId),
    ...sortedInto.map((entry) => entry.video.videoId),
  ];
  const excluded = new Set([
    ...watchedVideoIds(db, userId, candidateIds),
    ...dislikedVideoIds(db, userId, candidateIds),
  ]);
  const nowSec = nowUnix();

  return themesToShow
    .map((theme, index) => {
      const ownByChannel = new Map<string, UnifiedVideo[]>();
      for (const channelId of channelLists[index] ?? []) {
        ownByChannel.set(
          channelId,
          // A video not sorted yet follows its channel, into its main and
          // second themes alike.
          (videosByChannel.get(channelId) ?? []).filter((video) => {
            const sorted = sortedTheme.get(video.videoId);
            return sorted === undefined || sorted === theme.id;
          }),
        );
      }
      const suggestionsByChannel = new Map<string, UnifiedVideo[]>();
      for (const entry of sortedInto) {
        if (entry.themeId !== theme.id) continue;
        const channelId = entry.video.channelId ?? "";
        if (subscribed.has(channelId)) {
          const list = ownByChannel.get(channelId) ?? [];
          if (!list.some((video) => video.videoId === entry.video.videoId)) {
            list.push(withoutReason(entry.video));
          }
          ownByChannel.set(channelId, list);
        } else if (
          !blocked.has(channelId) &&
          isRecentSuggestion(entry.video, nowSec)
        ) {
          const list = suggestionsByChannel.get(channelId) ?? [];
          list.push({
            ...entry.video,
            recommendationReason: entry.video.recommendationReason ?? {
              kind: "discovery",
            },
          });
          suggestionsByChannel.set(channelId, list);
        }
      }
      const newestFirst = (videos: UnifiedVideo[]) =>
        videos.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
      const own = mergeThemeRow(
        [...ownByChannel].map(([channelId, videos]) => ({
          weight: weights.get(channelId) ?? 0,
          videos: newestFirst(videos),
        })),
        {
          perChannel: shape.perChannel,
          limit: shape.limit,
          exclude: excluded,
          order: shape.order,
          nowSec,
        },
      );
      const suggestions = mergeThemeRow(
        [...suggestionsByChannel.values()].map((videos) => ({
          weight: 0,
          videos: newestFirst(videos),
        })),
        {
          perChannel: 1,
          limit: Math.floor(shape.limit * SUGGESTION_SHARE),
          exclude: new Set([...excluded, ...own.map((video) => video.videoId)]),
          order: "newest",
          nowSec,
        },
      );
      return {
        theme: { id: theme.id, name: theme.name },
        videos: mixSuggestions(own, suggestions, shape.limit, shape.order),
      };
    })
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
