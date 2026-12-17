"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { watchHref } from "@/components/home/home-rails";
import { describeVideo } from "@/components/home/home-rows";
import { groupFeedByDay } from "@/components/subscriptions/feed-days";
import type { SubscriptionFeedVideo } from "@/components/subscriptions/subscriptions-data";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoCard, VideoCardSkeleton } from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { trpc } from "@/trpc/react";

const FEED_PAGE_SIZE = 24;
const GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-3 gap-y-8";
const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

/**
 * Uploads from every subscribed channel, newest first. Each visit starts
 * from a fresh first page instead of reloading every page scrolled through
 * last time; the feed also reloads when the window regains focus.
 */
export function useSubscriptionFeed() {
  const [refreshToken] = useState(() => Date.now());
  return trpc.subscriptions.mergedFeedInfinite.useInfiniteQuery(
    { limit: FEED_PAGE_SIZE, refreshToken },
    {
      getNextPageParam: (page) => page.nextCursor ?? undefined,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
  );
}

type SubscriptionFeedQuery = ReturnType<typeof useSubscriptionFeed>;

/** A feed's place while it loads: a day heading over a few blank cards. */
export function SubscriptionFeedSkeleton() {
  return (
    <div aria-hidden="true" className="gutter">
      <Skeleton className="mb-3.5 h-7 w-28" />
      <div className={GRID}>
        {SKELETON_KEYS.map((key) => (
          <VideoCardSkeleton key={key} />
        ))}
      </div>
    </div>
  );
}

export function FeedNotice({
  title,
  detail,
  retrying,
  onRetry,
}: {
  title: string;
  detail: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="gutter flex flex-wrap items-center gap-x-4 gap-y-3"
    >
      <IconWarning className="shrink-0 text-warn" />
      <p className="min-w-0 flex-1 text-md">
        {title} <span className="text-muted">{detail}</span>
      </p>
      <Button size="sm" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}

function NoUploads({
  retrying,
  onRetry,
}: {
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="gutter flex flex-col items-center gap-2 py-16 text-center">
      <h2 className="font-display text-h2 font-bold">No uploads to show</h2>
      <p className="max-w-md text-md text-muted">
        The video sources found nothing from your channels. They may be slow
        right now.
      </p>
      <Button className="mt-4" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying…" : "Try again"}
      </Button>
    </div>
  );
}

/** A feed video; once watched, its still fades and its meta line says so. */
function SubscriptionVideoCard({ video }: { video: SubscriptionFeedVideo }) {
  const meta = [describeVideo(video), video.watched ? "Watched" : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <VideoCard
      href={watchHref(video.videoId)}
      video={video}
      meta={meta}
      className={
        video.watched
          ? "[&_img]:opacity-45 [&_img]:transition-opacity focus-within:[&_img]:opacity-100 hover:[&_img]:opacity-100"
          : undefined
      }
      actions={
        <VideoCardMenu
          video={{
            videoId: video.videoId,
            title: video.title,
            channelId: video.channelId,
            channelName: video.channelName,
            durationSeconds: video.durationSeconds,
          }}
        />
      }
    />
  );
}

/**
 * The feed split into days of the viewer's calendar. The next page loads
 * when the end comes within a screen of the viewport, until the feed runs
 * out; a page that fails waits for Retry rather than trying again on its own.
 */
export function SubscriptionFeed({ feed }: { feed: SubscriptionFeedQuery }) {
  const pages = feed.data?.pages;
  const days = useMemo(
    () =>
      groupFeedByDay(pages?.flatMap((page) => page.videos) ?? [], new Date()),
    [pages],
  );

  const sentinelRef = useRef<HTMLDivElement>(null);
  const [nearEnd, setNearEnd] = useState(false);
  const shown = days.length > 0;
  const {
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = feed;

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

  // Checked again after every page, so a page of repeats still pulls the next
  // one while the end stays in view. A reload in flight is left alone:
  // starting a page would cancel it.
  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetching && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [nearEnd, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  // Once a page is in, a failed reload or next page keeps the videos on screen.
  if (!pages) {
    if (!feed.isError) return <SubscriptionFeedSkeleton />;
    return (
      <FeedNotice
        title="Your feed couldn't load."
        detail={
          feed.error.message || "The video sources may be slow or unreachable."
        }
        retrying={feed.isFetching}
        onRetry={() => void feed.refetch()}
      />
    );
  }

  if (!shown) {
    return (
      <NoUploads
        retrying={feed.isFetching}
        onRetry={() => void feed.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {days.map((day) => (
        <section
          key={day.key}
          aria-labelledby={`feed-day-${day.key}`}
          className="gutter"
        >
          <h2
            id={`feed-day-${day.key}`}
            className="mb-3.5 font-display text-h2 font-bold"
          >
            {day.label}
          </h2>
          <ul className={GRID}>
            {day.videos.map((video) => (
              <li key={video.videoId}>
                <SubscriptionVideoCard video={video} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {isFetchingNextPage ? (
        <div aria-hidden="true" className={`gutter ${GRID}`}>
          {SKELETON_KEYS.map((key) => (
            <VideoCardSkeleton key={key} />
          ))}
        </div>
      ) : null}
      <p aria-live="polite" className="sr-only">
        {isFetchingNextPage ? "Loading more videos" : ""}
      </p>
      {isFetchNextPageError ? (
        <FeedNotice
          title="More videos couldn't load."
          detail="The video sources may be slow or unreachable."
          retrying={isFetchingNextPage}
          onRetry={() => void fetchNextPage()}
        />
      ) : null}
      <div ref={sentinelRef} aria-hidden="true" className="h-px" />
      {!hasNextPage ? (
        <p className="gutter flex items-center gap-4 text-sm text-muted">
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
          You're all caught up
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </p>
      ) : null}
    </div>
  );
}
