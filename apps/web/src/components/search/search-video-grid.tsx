"use client";

import { useEffect, useRef, useState } from "react";
import { watchHref } from "@/components/home/home-rails";
import { describeVideo } from "@/components/home/home-rows";
import { SEARCH_GRID } from "@/components/search/search-skeleton";
import { Button } from "@/components/ui/button";
import { VideoCard, VideoCardSkeleton } from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import type { UnifiedVideo } from "@/server/services/proxy.types";

const LOADING_KEYS = ["a", "b", "c", "d"] as const;

/**
 * Video results as a grid that loads the next page when its end comes
 * within a screen of the viewport. A page that fails stops the loading and
 * offers to try again.
 */
export function SearchVideoGrid({
  videos,
  signedIn,
  hasNextPage,
  isFetchingNextPage,
  nextPageFailed,
  fetchNextPage,
}: {
  videos: readonly UnifiedVideo[];
  signedIn: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  nextPageFailed: boolean;
  fetchNextPage: () => unknown;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [nearEnd, setNearEnd] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => setNearEnd(entries[0]?.isIntersecting ?? false),
      { rootMargin: "100% 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  // Checked again after every page, so a short page still pulls the next
  // one while the end stays in view.
  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetchingNextPage && !nextPageFailed) {
      void fetchNextPage();
    }
  }, [nearEnd, hasNextPage, isFetchingNextPage, nextPageFailed, fetchNextPage]);

  return (
    <section aria-labelledby="search-videos-title">
      <h2
        id="search-videos-title"
        className="mb-3.5 font-display text-h2 font-bold"
      >
        Videos
      </h2>
      <ul className={SEARCH_GRID}>
        {videos.map((video) => (
          <li key={video.videoId}>
            <VideoCard
              href={watchHref(video.videoId)}
              video={video}
              meta={describeVideo(video, { views: true, date: true })}
              actions={
                signedIn ? (
                  <VideoCardMenu
                    video={{
                      videoId: video.videoId,
                      title: video.title,
                      channelId: video.channelId,
                      channelName: video.channelName,
                      durationSeconds: video.durationSeconds,
                    }}
                  />
                ) : null
              }
            />
          </li>
        ))}
      </ul>
      {isFetchingNextPage ? (
        <div aria-hidden="true" className={`${SEARCH_GRID} mt-8`}>
          {LOADING_KEYS.map((key) => (
            <VideoCardSkeleton key={key} />
          ))}
        </div>
      ) : null}
      <p aria-live="polite" className="sr-only">
        {isFetchingNextPage ? "Loading more results" : ""}
      </p>
      <div ref={sentinelRef} aria-hidden="true" className="h-px" />
      {nextPageFailed && !isFetchingNextPage ? (
        <div
          role="alert"
          className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3"
        >
          <p className="text-md text-muted">More results couldn't load.</p>
          <Button size="sm" onClick={() => void fetchNextPage()}>
            Try again
          </Button>
        </div>
      ) : null}
      {!hasNextPage && !nextPageFailed ? (
        <p className="mt-12 flex items-center gap-4 text-sm text-muted">
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
          End of results
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </p>
      ) : null}
    </section>
  );
}
