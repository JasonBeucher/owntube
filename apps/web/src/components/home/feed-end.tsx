"use client";

import { useEffect, useRef, useState } from "react";
import { GridSkeleton } from "@/components/home/home-grid";
import { Button } from "@/components/ui/button";

export type FeedPagination = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isFetching: boolean;
  fetchNextPage: () => unknown;
};

/** Keep scrolling when the last page contained only already visible videos.
 * Never interrupt a refresh or retry a failed page without user input. */
export function FeedEnd({ query }: { query: FeedPagination }) {
  const {
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isFetching,
    fetchNextPage,
  } = query;
  const sentinel = useRef<HTMLDivElement>(null);
  const [nearEnd, setNearEnd] = useState(false);
  useEffect(() => {
    const target = sentinel.current;
    if (!target || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => setNearEnd(entries[0]?.isIntersecting ?? false),
      { rootMargin: "600px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage]);
  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetching && !isFetchNextPageError)
      void fetchNextPage();
  }, [nearEnd, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  if (!hasNextPage) return null;
  return (
    <div ref={sentinel} className="min-h-px">
      {isFetchingNextPage ? <GridSkeleton /> : null}
      {isFetchNextPageError ? (
        <div role="alert" className="flex items-center justify-center gap-3">
          Couldn't load more videos.
          <Button disabled={isFetching} onClick={() => void fetchNextPage()}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
