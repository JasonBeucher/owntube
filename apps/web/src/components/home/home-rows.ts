import { formatPublishedLabel, formatViews } from "@/lib/video-display";
import { resumeFraction, resumeStart } from "@/player/core/resume";
import type { ResumeEntry } from "@/server/playback/plan.types";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Cards per row; the feed's remainder goes to the "More for you" grid. */
export const HOME_ROW_LIMITS = {
  featured: 6,
  continueWatching: 12,
  fromChannels: 16,
  forYou: 16,
  theme: 16,
  discover: 16,
  shorts: 18,
  trending: 20,
} as const;

/** Below this many new videos, a theme row is left out. */
export const THEME_ROW_MIN_VIDEOS = 4;

/** A history row as `history.list` returns it. */
export type HistoryRow = {
  videoId: string;
  channelId: string;
  videoTitle: string;
  channelName: string;
  thumbnailUrl?: string;
};

export type ContinueWatchingItem = {
  videoId: string;
  title: string;
  channelId: string;
  channelName: string;
  thumbnailUrl?: string;
  /** Seconds still to watch, or null when the length is unknown. */
  remainingSeconds: number | null;
  /** 0..1 for the progress bar. */
  progress: number;
};

/**
 * Videos left part-way, newest first. A video watched several times appears
 * once; finished ones, and ones barely started, are left out.
 */
export function buildContinueWatching(
  history: readonly HistoryRow[],
  resume: ReadonlyMap<string, ResumeEntry>,
): ContinueWatchingItem[] {
  const seen = new Set<string>();
  const items: ContinueWatchingItem[] = [];
  for (const row of history) {
    if (seen.has(row.videoId)) continue;
    seen.add(row.videoId);
    const entry = resume.get(row.videoId);
    if (!entry || resumeStart(entry) === 0) continue;
    const duration = entry.videoDurationSeconds;
    items.push({
      videoId: row.videoId,
      title: row.videoTitle,
      channelId: row.channelId,
      channelName: row.channelName,
      thumbnailUrl: row.thumbnailUrl,
      remainingSeconds:
        duration > 0 ? Math.max(0, duration - entry.positionSeconds) : null,
      progress: resumeFraction(entry) ?? 0,
    });
  }
  return items;
}

export type HomeThemeRow = {
  theme: { id: number; name: string };
  videos: UnifiedVideo[];
};

export type HomeRowSources = {
  /** `feed.home` pages, flattened in order. */
  feed: readonly UnifiedVideo[];
  continueWatching: readonly ContinueWatchingItem[];
  /** Rows of the themes the local LLM built, in home order. */
  themes: readonly HomeThemeRow[];
  /** Latest videos of the subscriptions, when there are no theme rows. */
  fromChannels: readonly UnifiedVideo[];
  /** Videos from unknown channels, on searches the local LLM picked. */
  discover: readonly UnifiedVideo[];
  shorts: readonly UnifiedVideo[];
  trending: readonly UnifiedVideo[];
};

export type HomeRows = {
  /** The first picks of the feed, in the feature at the top. */
  featured: UnifiedVideo[];
  continueWatching: ContinueWatchingItem[];
  forYou: UnifiedVideo[];
  themes: HomeThemeRow[];
  fromChannels: UnifiedVideo[];
  discover: UnifiedVideo[];
  shorts: UnifiedVideo[];
  trending: UnifiedVideo[];
  /** The rest of the feed, under the rows. */
  more: UnifiedVideo[];
};

/**
 * Splits the sources into the home rows. Videos left part-way are reserved
 * first, so none is recommended again; then the feed fills the feature and
 * "For you" before the themes, subscriptions and trending, which load later,
 * so the first screen stays in place when they arrive. Each video appears
 * once; a theme left with too few new videos is dropped and frees them.
 */
export function planHomeRows(sources: HomeRowSources): HomeRows {
  const claimed = new Set<string>();
  function take<T extends { videoId: string }>(
    videos: readonly T[],
    limit = Number.POSITIVE_INFINITY,
  ): T[] {
    const out: T[] = [];
    for (const video of videos) {
      if (out.length >= limit) break;
      if (claimed.has(video.videoId)) continue;
      claimed.add(video.videoId);
      out.push(video);
    }
    return out;
  }

  const continueWatching = take(
    sources.continueWatching,
    HOME_ROW_LIMITS.continueWatching,
  );
  const featured = take(sources.feed, HOME_ROW_LIMITS.featured);
  const forYou = take(sources.feed, HOME_ROW_LIMITS.forYou);
  const themes: HomeThemeRow[] = [];
  for (const row of sources.themes) {
    const fresh = row.videos.filter((video) => !claimed.has(video.videoId));
    if (
      new Set(fresh.map((video) => video.videoId)).size < THEME_ROW_MIN_VIDEOS
    ) {
      continue;
    }
    themes.push({
      theme: row.theme,
      videos: take(fresh, HOME_ROW_LIMITS.theme),
    });
  }
  const fromChannels = take(sources.fromChannels, HOME_ROW_LIMITS.fromChannels);
  const discover = take(sources.discover, HOME_ROW_LIMITS.discover);
  const shorts = take(sources.shorts, HOME_ROW_LIMITS.shorts);
  const trending = take(sources.trending, HOME_ROW_LIMITS.trending);
  const more = take(sources.feed);
  return {
    featured,
    continueWatching,
    forYou,
    themes,
    fromChannels,
    discover,
    shorts,
    trending,
    more,
  };
}

/** Feed pages fetched at most, as a stop for a runaway scroll. */
export const MAX_FEED_PAGES = 32;

/**
 * Cursor of the next `feed.home` page: the count the server actually served,
 * not the unique videos shown. Its caches can reorder between pages, so a
 * page may overlap earlier ones; stopping on that would end the scroll early.
 */
export function nextFeedCursor(
  lastPage: { videos: readonly unknown[]; hasMore: boolean },
  allPages: readonly { videos: readonly unknown[] }[],
): number | undefined {
  if (!lastPage.hasMore || lastPage.videos.length === 0) return undefined;
  if (allPages.length >= MAX_FEED_PAGES) return undefined;
  return allPages.reduce((count, page) => count + page.videos.length, 0);
}

/** One meta line for a card: channel, then views and date when asked. */
export function describeVideo(
  video: Pick<
    UnifiedVideo,
    "channelName" | "viewCount" | "publishedText" | "publishedAt"
  >,
  { views = false, date = true }: { views?: boolean; date?: boolean } = {},
): string {
  return [
    video.channelName?.trim() || null,
    views ? formatViews(video.viewCount) : null,
    date ? formatPublishedLabel(video.publishedText, video.publishedAt) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "34 min", "1 h 12 min", "2 h". */
export function formatRuntime(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "12 min left", "1 h 5 min left", "Under a minute left". */
export function formatTimeLeft(seconds: number): string {
  if (seconds < 30) return "Under a minute left";
  return `${formatRuntime(seconds)} left`;
}
