"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  readSeenShortIds,
  recordSeenShortIds,
} from "@/lib/shorts-seen-storage";
import {
  afterPage,
  appendShorts,
  type FeedPaging,
  INITIAL_PAGING,
  needsMore,
  withoutSeen,
} from "@/player/core/shorts-feed";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

/** Shorts asked for per page. */
const PAGE_SIZE = 24;
/** The server accepts this many ids to leave out. */
const MAX_EXCLUDED = 200;
/** Pause before asking again after a page that brought nothing new. */
const EMPTY_PAGE_DELAY_MS = 1_200;
/** Pause before asking again after a failed request, doubled each time. */
const FAILED_PAGE_DELAY_MS = 2_000;
/** Failed requests in a row before the feed waits for Try again. */
const GIVE_UP_AFTER_FAILURES = 4;

export type ShortsFeedProblem = {
  message: string;
  /** The upstream asked us to slow down; retrying at once won't help. */
  rateLimited: boolean;
  /** No Piped or Invidious instance is set up at all. */
  noSource: boolean;
};

/**
 * The Shorts list: the server's first page, then more pages as the viewer
 * nears the end. Shorts the viewer has seen (history, earlier visits on
 * this device) stay out, until the feed runs dry and has to recycle them.
 * The list only grows, so the scroll position never jumps.
 */
export function useShortsFeed({
  region,
  initialItems,
  initialCursor,
  initialExcluded,
  keepVideoId,
  activeIndex,
  signedIn,
}: {
  region: string;
  initialItems: UnifiedVideo[];
  /** Null when the server returned the last page; undefined when its first fetch failed. */
  initialCursor: string | null | undefined;
  /** Shorts seen lately, which the server already knew about. */
  initialExcluded: string[];
  /** The short a shared link opened, shown even if already seen. */
  keepVideoId?: string;
  activeIndex: number;
  signedIn: boolean;
}) {
  const utils = trpc.useUtils();
  const { mutate: markSeenOnServer } = trpc.shorts.markSeen.useMutation();
  const [items, setItems] = useState(() =>
    withoutSeen(initialItems, new Set(initialExcluded), keepVideoId),
  );
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<ShortsFeedProblem | null>(null);
  const [failures, setFailures] = useState(0);
  const [paging, setPaging] = useState<FeedPaging>(INITIAL_PAGING);
  const pagingRef = useRef(paging);
  const [hasMore, setHasMore] = useState(initialCursor !== null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const cursor = useRef(initialCursor);
  const inFlight = useRef(false);
  // Requests and filters read these; they never need a render of their own.
  const excluded = useRef(new Set(initialExcluded));
  const recorded = useRef(new Set(initialExcluded));

  // Shorts seen on this device in earlier visits, which an anonymous viewer
  // has nowhere else; read after hydration since the server can't see them.
  useEffect(() => {
    const local = readSeenShortIds();
    if (local.length === 0) return;
    for (const id of local) {
      excluded.current.add(id);
      recorded.current.add(id);
    }
    setItems((current) => {
      const kept = withoutSeen(current, excluded.current, keepVideoId);
      return kept.length === current.length ? current : kept;
    });
  }, [keepVideoId]);

  const loadMore = useCallback(async () => {
    if (inFlight.current || cursor.current === null) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const page = await utils.client.shorts.feed.query({
        region,
        limit: PAGE_SIZE,
        cursor: cursor.current ?? undefined,
        // Recycling asks for seen shorts too, or the server would filter
        // them out again.
        excludeVideoIds: pagingRef.current.recycle
          ? undefined
          : [...excluded.current].slice(-MAX_EXCLUDED),
      });
      cursor.current = page.nextCursor ?? null;
      setHasMore(cursor.current !== null);
      const result = appendShorts(
        itemsRef.current,
        page.videos,
        pagingRef.current.recycle ? null : excluded.current,
      );
      if (result.added > 0) {
        itemsRef.current = result.items;
        setItems(result.items);
      }
      pagingRef.current = afterPage(pagingRef.current, result.added);
      setPaging(pagingRef.current);
      setFailures(0);
      setProblem(
        itemsRef.current.length === 0
          ? {
              message: page.warning ?? "No shorts right now.",
              rateLimited: false,
              noSource: !page.upstream.anyConfigured,
            }
          : null,
      );
    } catch (error) {
      setFailures((count) => count + 1);
      const code = (error as { data?: { code?: string } }).data?.code;
      setProblem({
        message:
          code === "TOO_MANY_REQUESTS"
            ? "Too many requests. Wait a moment, then try again."
            : "Shorts are unavailable right now.",
        rateLimited: code === "TOO_MANY_REQUESTS",
        noSource: false,
      });
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [region, utils]);

  // Ask for more when the list is short or the viewer nears its end. After
  // a page that brought nothing new, wait a little before asking again;
  // after a failed request, wait longer each time, then leave it to Try
  // again rather than asking in a loop.
  useEffect(() => {
    if (loading || problem?.rateLimited) return;
    if (!needsMore({ activeIndex, count: items.length, paging, hasMore })) {
      return;
    }
    if (failures > 0) {
      if (failures >= GIVE_UP_AFTER_FAILURES) return;
      const timer = window.setTimeout(
        () => void loadMore(),
        FAILED_PAGE_DELAY_MS * 2 ** (failures - 1),
      );
      return () => window.clearTimeout(timer);
    }
    if (paging.emptyPages === 0) {
      void loadMore();
      return;
    }
    const timer = window.setTimeout(() => void loadMore(), EMPTY_PAGE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    activeIndex,
    items.length,
    paging,
    hasMore,
    loading,
    problem,
    failures,
    loadMore,
  ]);

  /** Keeps a short out of later pages and visits, here and on the server. */
  const markSeen = useCallback(
    (video: UnifiedVideo) => {
      const id = video.videoId;
      if (recorded.current.has(id)) return;
      recorded.current.add(id);
      excluded.current.add(id);
      recordSeenShortIds([id]);
      if (!signedIn) return;
      markSeenOnServer({
        videoId: id,
        channelId: video.channelId ?? "unknown",
      });
    },
    [markSeenOnServer, signedIn],
  );

  const retry = useCallback(() => {
    setProblem(null);
    setFailures(0);
    // An empty feed starts over from the first page.
    if (itemsRef.current.length === 0) {
      cursor.current = undefined;
      setHasMore(true);
    }
    pagingRef.current = INITIAL_PAGING;
    setPaging(INITIAL_PAGING);
    void loadMore();
  }, [loadMore]);

  return {
    items,
    loading,
    problem,
    /** The server has no more pages, or the feed gave up after empty ones. */
    finished: !hasMore || paging.exhausted,
    /** More shorts couldn't load; the list waits for Try again. */
    stalled:
      problem !== null &&
      (problem.rateLimited || failures >= GIVE_UP_AFTER_FAILURES),
    markSeen,
    retry,
  };
}
