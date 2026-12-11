"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  buildContinueWatching,
  nextFeedCursor,
} from "@/components/home/home-rows";
import type { ResumeEntry } from "@/server/playback/plan.types";
import { trpc } from "@/trpc/react";

const FEED_PAGE_SIZE = 24;
/** While the server rebuilds the recommendation pool, the feed reloads this often… */
const POOL_REFRESH_DELAY_MS = 2_000;
/** …and gives up after this many tries, keeping what it has. */
const POOL_REFRESH_MAX_ATTEMPTS = 6;
/**
 * History rows scanned for videos left part-way: the most the API returns,
 * since Shorts crowd recent history.
 */
const CONTINUE_WATCHING_SCAN = 100;

/**
 * The paged `feed.home` stream. While the server reports its pool as still
 * building (`refreshing`), the feed reloads every two seconds, a few times,
 * so fresh recommendations replace the stale or trending stand-ins.
 */
export function useHomeFeed(region: string) {
  const feed = trpc.feed.home.useInfiniteQuery(
    { region, pageSize: FEED_PAGE_SIZE },
    {
      initialCursor: 0,
      getNextPageParam: nextFeedCursor,
      placeholderData: (previous) => previous,
    },
  );

  const pages = feed.data?.pages;
  const lastPage = pages?.[pages.length - 1];
  const refreshing = lastPage?.refreshing ?? false;
  const attemptsRef = useRef(0);
  const { isFetching, refetch } = feed;

  useEffect(() => {
    if (!refreshing) {
      attemptsRef.current = 0;
      return;
    }
    if (attemptsRef.current >= POOL_REFRESH_MAX_ATTEMPTS) return;
    const timer = window.setTimeout(() => {
      if (isFetching) return;
      attemptsRef.current += 1;
      void refetch();
    }, POOL_REFRESH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [isFetching, refetch, refreshing]);

  const videos = useMemo(
    () => pages?.flatMap((page) => page.videos) ?? [],
    [pages],
  );

  return {
    feed,
    videos,
    kind: pages?.[0]?.kind,
    coldStart: pages?.[0]?.coldStart ?? false,
  };
}

/** Videos left part-way: recent history, with each one's saved position. */
export function useContinueWatching(enabled: boolean) {
  const history = trpc.history.list.useQuery(
    { page: 1, pageSize: CONTINUE_WATCHING_SCAN },
    { enabled },
  );
  const videoIds = useMemo(
    () => [...new Set(history.data?.map((row) => row.videoId) ?? [])],
    [history.data],
  );
  const positions = trpc.history.resumePositions.useQuery(
    { videoIds },
    { enabled: enabled && videoIds.length > 0 },
  );

  const items = useMemo(() => {
    if (!history.data || !positions.data) return [];
    const resume = new Map<string, ResumeEntry>(
      positions.data.map(({ videoId, ...entry }) => [videoId, entry]),
    );
    return buildContinueWatching(history.data, resume);
  }, [history.data, positions.data]);

  const pending =
    enabled &&
    (history.isPending || (videoIds.length > 0 && positions.isPending));
  return { items, pending };
}
