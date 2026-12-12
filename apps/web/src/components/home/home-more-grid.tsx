"use client";

import { useEffect, useRef, useState } from "react";
import { FeedVideoCard } from "@/components/home/home-rails";
import { VideoCardSkeleton } from "@/components/ui/video-card";
import type { UnifiedVideo } from "@/server/services/proxy.types";

const GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))] gap-x-3 gap-y-8";
const LOADING_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

/**
 * The rest of the feed as a grid that loads its next page when its end
 * comes within a screen of the viewport, until the feed runs out.
 */
export function HomeMoreGrid({
  title,
  videos,
  signedIn,
  recommended,
  hasNextPage,
  isFetchingNextPage,
  isFetching,
  fetchNextPage,
}: {
  title: string;
  videos: readonly UnifiedVideo[];
  signedIn: boolean;
  recommended: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** Any fetch of the feed, including the pool refresh reloads. */
  isFetching: boolean;
  fetchNextPage: () => unknown;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [nearEnd, setNearEnd] = useState(false);
  const shown = videos.length > 0 || hasNextPage;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!shown || !sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => setNearEnd(entries[0]?.isIntersecting ?? false),
      { rootMargin: "100% 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [shown]);

  // Checked again after every page, so a page whose videos were all shown
  // higher up still pulls the next one while the end stays in view. A reload
  // in flight is left alone: starting a page would cancel it.
  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetching) void fetchNextPage();
  }, [nearEnd, hasNextPage, isFetching, fetchNextPage]);

  if (!shown) return null;

  return (
    <section aria-labelledby="home-more-title" className="gutter">
      <h2
        id="home-more-title"
        className="mb-3.5 font-display text-h2 font-bold"
      >
        {title}
      </h2>
      <ul className={GRID}>
        {videos.map((video) => (
          <li key={video.videoId}>
            <FeedVideoCard
              video={video}
              meta="date"
              signedIn={signedIn}
              recommended={recommended}
            />
          </li>
        ))}
      </ul>
      {isFetchingNextPage ? (
        <div aria-hidden="true" className={`${GRID} mt-8`}>
          {LOADING_KEYS.map((key) => (
            <VideoCardSkeleton key={key} />
          ))}
        </div>
      ) : null}
      <p aria-live="polite" className="sr-only">
        {isFetchingNextPage ? "Loading more videos" : ""}
      </p>
      <div ref={sentinelRef} aria-hidden="true" className="h-px" />
      {!hasNextPage && videos.length > 0 ? (
        <p className="mt-12 flex items-center gap-4 text-sm text-muted">
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
          You're all caught up
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </p>
      ) : null}
    </section>
  );
}
