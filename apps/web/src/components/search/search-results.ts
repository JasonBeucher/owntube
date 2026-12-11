import { formatTimeLeft } from "@/components/home/home-rows";
import { formatPublishedLabel } from "@/lib/video-display";
import { resumeFraction, resumeStart } from "@/player/core/resume";
import type { ResumeEntry } from "@/server/playback/plan.types";
import type {
  UnifiedChannel,
  UnifiedVideo,
} from "@/server/services/proxy.types";

/** Longest query `search.videos` accepts. */
export const SEARCH_QUERY_MAX = 500;
/** Longest query `history.list` accepts. */
export const HISTORY_QUERY_MAX = 128;
/** Videos asked for per page of results. */
export const SEARCH_PAGE_SIZE = 20;
/** Pages fetched at most, as a stop for a runaway scroll. */
export const MAX_SEARCH_PAGES = 20;
/** Channels shown above the videos: the first as a card, the rest listed. */
export const CHANNELS_SHOWN = 6;

/** The `q` of a search URL, trimmed and cut to what the server accepts. */
export function readSearchQuery(raw: string | string[] | undefined): string {
  return typeof raw === "string" ? raw.trim().slice(0, SEARCH_QUERY_MAX) : "";
}

/** Channels with the most subscribers first. */
export function sortChannelsBySubscribers(
  channels: readonly UnifiedChannel[],
): UnifiedChannel[] {
  return [...channels].sort(
    (a, b) => (b.subscriberCount ?? 0) - (a.subscriberCount ?? 0),
  );
}

type SearchPage = {
  videos: readonly Pick<UnifiedVideo, "videoId">[];
  continuation?: string | null;
};

/**
 * Continuation for the page after `lastPage`, or undefined to stop: when
 * the source has no more, at the page cap, when a continuation comes round
 * again, or when a page brings no video the earlier ones didn't have.
 */
export function nextSearchContinuation(
  lastPage: SearchPage,
  allPages: readonly SearchPage[],
  _lastPageParam: string | null,
  allPageParams: readonly (string | null)[],
): string | undefined {
  const next = lastPage.continuation;
  if (!next) return undefined;
  if (allPages.length >= MAX_SEARCH_PAGES) return undefined;
  if (allPageParams.includes(next)) return undefined;
  if (allPages.length > 1) {
    const earlier = new Set(
      allPages
        .slice(0, -1)
        .flatMap((page) => page.videos.map((v) => v.videoId)),
    );
    if (lastPage.videos.every((video) => earlier.has(video.videoId))) {
      return undefined;
    }
  }
  return next;
}

/** Every page's videos in order, each video once. */
export function mergeSearchVideos<T extends { videoId: string }>(
  pages: readonly { videos: readonly T[] }[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const page of pages) {
    for (const video of page.videos) {
      if (seen.has(video.videoId)) continue;
      seen.add(video.videoId);
      out.push(video);
    }
  }
  return out;
}

/**
 * Looser versions of a query that found nothing: without punctuation,
 * without filler words ("official", "lyrics"…), or its first few words.
 */
export function buildDidYouMeanSuggestions(query: string): string[] {
  const q = query.trim();
  if (!q) return [];
  const out: string[] = [];
  const seen = new Set<string>([q.toLowerCase()]);
  const push = (candidate: string) => {
    const c = candidate.replace(/\s+/g, " ").trim();
    const key = c.toLowerCase();
    if (!c || seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  const plain = q.replace(/[^\p{L}\p{N}\s]/gu, " ");
  push(plain);
  push(plain.replace(/\b(official|video|music|lyrics|topic)\b/giu, " "));
  push(
    q
      .split(/\s+/)
      .filter((word) => word.length > 2)
      .slice(0, 4)
      .join(" "),
  );
  return out.slice(0, 3);
}

/** A row as `history.list` returns it. */
export type HistoryMatchRow = {
  id: number;
  videoId: string;
  channelId: string;
  videoTitle: string;
  channelName: string;
  thumbnailUrl?: string;
  startedAt: number;
  positionSeconds: number;
  videoDurationSeconds: number;
  completed: number;
};

export type HistoryMatch = {
  videoId: string;
  title: string;
  thumbnailUrl?: string;
  /** "Channel · watched 3 days ago · 12 min left". */
  meta: string;
  /** 0..1 for the progress bar, or null when there is none to draw. */
  progress: number | null;
};

/**
 * Watched videos matching the query, newest first and each once, with what
 * a row says under its title.
 */
export function buildHistoryMatches(
  rows: readonly HistoryMatchRow[],
): HistoryMatch[] {
  const seen = new Set<string>();
  const matches: HistoryMatch[] = [];
  for (const row of rows) {
    if (seen.has(row.videoId)) continue;
    seen.add(row.videoId);
    const entry: ResumeEntry = {
      positionSeconds: row.positionSeconds,
      videoDurationSeconds: row.videoDurationSeconds,
      completed: row.completed === 1,
    };
    const watched = formatPublishedLabel(undefined, row.startedAt);
    const resumeAt = resumeStart(entry);
    const status = entry.completed
      ? "finished"
      : resumeAt > 0 && entry.videoDurationSeconds > 0
        ? formatTimeLeft(entry.videoDurationSeconds - resumeAt)
        : null;
    matches.push({
      videoId: row.videoId,
      title: row.videoTitle,
      thumbnailUrl: row.thumbnailUrl,
      meta: [row.channelName, watched ? `watched ${watched}` : null, status]
        .filter(Boolean)
        .join(" · "),
      // The bar goes with the status: none where playback would start over.
      progress: status ? resumeFraction(entry) : null,
    });
  }
  return matches;
}

/** Why a search didn't go through, as the page words it. */
export function describeSearchFailure(code: string | undefined): {
  title: string;
  hint: string;
} {
  if (code === "TOO_MANY_REQUESTS") {
    return {
      title: "Too many searches in a row.",
      hint: "Wait a few seconds, then try again.",
    };
  }
  return {
    title: "Search didn't go through.",
    hint: "The video sources may be slow or unreachable.",
  };
}
