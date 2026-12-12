"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  CHANNELS_SHOWN,
  mergeSearchVideos,
  nextSearchContinuation,
  SEARCH_PAGE_SIZE,
  sortChannelsBySubscribers,
} from "@/components/search/search-results";
import type { SearchVideosResult } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

/** Results stay as they are for a while: the server caches searches too. */
const SEARCH_STALE_MS = 5 * 60_000;

/**
 * The pages of `search.videos` for `q`, starting from the page the server
 * rendered, or fetching on mount for a topic. A failed server request
 * (explicit null) waits for a retry.
 */
export function useSearchResults(q: string, first?: SearchVideosResult | null) {
  const utils = trpc.useUtils();
  const [retried, setRetried] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ["search.videos", { q, limit: SEARCH_PAGE_SIZE }],
    queryFn: ({ pageParam, signal }) =>
      utils.client.search.videos.query(
        {
          q,
          limit: SEARCH_PAGE_SIZE,
          continuation: pageParam ?? undefined,
        },
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: nextSearchContinuation,
    initialData: first ? { pages: [first], pageParams: [null] } : undefined,
    enabled: first !== null || retried,
    staleTime: SEARCH_STALE_MS,
    // Each call already tries every configured instance.
    retry: false,
  });

  const pages = query.data?.pages;
  const videos = useMemo(() => mergeSearchVideos(pages ?? []), [pages]);
  const channels = useMemo(
    () =>
      sortChannelsBySubscribers(pages?.[0]?.channels ?? []).slice(
        0,
        CHANNELS_SHOWN,
      ),
    [pages],
  );

  function retry() {
    if (retried) void query.refetch();
    else setRetried(true);
  }

  return {
    query,
    videos,
    channels,
    stale: pages?.[0]?.stale ?? false,
    retry,
  };
}
