"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  channelVideoMeta,
  resumeLookupIds,
  resumeProgressById,
} from "@/app/channel/[channelId]/channel-cards";
import {
  SHORTS_GRID,
  VIDEO_GRID,
} from "@/app/channel/[channelId]/channel-frame";
import { Button } from "@/components/ui/button";
import { IconClock, IconWarning } from "@/components/ui/icons";
import { VideoCard, VideoCardSkeleton } from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { mergeVideosNewestFirst } from "@/lib/published-sort-key";
import { trpcErrorCode } from "@/lib/trpc-error-code";
import { cn } from "@/lib/utils";
import { formatViews } from "@/lib/video-display";
import type {
  ChannelPageResult,
  ChannelTab,
  UnifiedVideo,
} from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

/** Channel pages change slowly; keep them between tab switches. */
const CHANNEL_STALE_MS = 5 * 60_000;
const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

const NOUN: Record<ChannelTab, string> = { videos: "videos", shorts: "Shorts" };

/** A rate limit won't lift in a second; anything else gets one more try. */
function retryUnlessRateLimited(failureCount: number, error: unknown) {
  return trpcErrorCode(error) !== "TOO_MANY_REQUESTS" && failureCount < 1;
}

/** Blank cards in the grid's shape while a page of it loads. */
export function ChannelGridSkeleton({
  tab,
  className,
}: {
  tab: ChannelTab;
  className?: string;
}) {
  const portrait = tab === "shorts";
  return (
    <div
      aria-hidden="true"
      className={cn(portrait ? SHORTS_GRID : VIDEO_GRID, className)}
    >
      {SKELETON_KEYS.map((key) => (
        <VideoCardSkeleton
          key={key}
          orientation={portrait ? "portrait" : "landscape"}
        />
      ))}
    </div>
  );
}

function GridMessage({
  tone,
  title,
  detail,
  action,
}: {
  tone: "empty" | "error";
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className="flex flex-col items-center gap-2 rounded-panel bg-surface px-6 py-16 text-center"
    >
      {tone === "error" ? (
        <IconWarning size={24} className="text-warn" />
      ) : null}
      <p className="text-md font-semibold">{title}</p>
      {detail ? <p className="max-w-md text-sm text-muted">{detail}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** Saved positions of the listed videos, one request per loaded page. */
function useResumeProgress(
  pages: readonly { videos: readonly UnifiedVideo[] }[],
  enabled: boolean,
) {
  const queries = trpc.useQueries((t) =>
    pages.map((page) =>
      t.history.resumePositions(
        { videoIds: resumeLookupIds(page.videos) },
        { enabled: enabled && page.videos.length > 0 },
      ),
    ),
  );
  return resumeProgressById(queries.flatMap((query) => query.data ?? []));
}

function ChannelCard({
  tab,
  video,
  progress,
  signedIn,
}: {
  tab: ChannelTab;
  video: UnifiedVideo;
  progress: number | undefined;
  signedIn: boolean;
}) {
  if (tab === "shorts") {
    return (
      <VideoCard
        orientation="portrait"
        href={`/shorts?v=${encodeURIComponent(video.videoId)}`}
        video={video}
        meta={formatViews(video.viewCount)}
      />
    );
  }
  return (
    <VideoCard
      href={`/watch/${encodeURIComponent(video.videoId)}`}
      video={video}
      meta={channelVideoMeta(video)}
      progress={progress}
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
  );
}

/**
 * A channel's videos or Shorts as a grid, newest first, that loads the next
 * page when its end comes within a screen of the viewport, until the
 * channel runs out. The videos start from the page the server rendered.
 */
export function ChannelVideoGrid({
  channelId,
  tab,
  initialPage,
  signedIn,
}: {
  channelId: string;
  tab: ChannelTab;
  initialPage?: ChannelPageResult;
  signedIn: boolean;
}) {
  const query = trpc.channel.page.useInfiniteQuery(
    { channelId, tab },
    {
      getNextPageParam: (last) => last.continuation ?? undefined,
      initialData: initialPage
        ? { pages: [initialPage], pageParams: [undefined] }
        : undefined,
      staleTime: CHANNEL_STALE_MS,
      retry: retryUnlessRateLimited,
    },
  );
  const pages = query.data?.pages;
  const videos = useMemo(
    () => mergeVideosNewestFirst(pages?.map((page) => page.videos) ?? []),
    [pages],
  );
  const progress = useResumeProgress(pages ?? [], signedIn && tab === "videos");
  const stale = pages?.at(-1)?.stale ?? false;

  const sentinelRef = useRef<HTMLDivElement>(null);
  const [nearEnd, setNearEnd] = useState(false);
  const shown = videos.length > 0;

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

  // Checked again after every page, so a page that adds nothing new (the
  // upstream repeated itself) still pulls the next one while the end stays
  // in view. A failed page waits for Retry rather than looping.
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } =
    query;
  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetching && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [nearEnd, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  if (query.isPending) {
    return (
      <div aria-busy="true">
        <p className="sr-only">Loading {NOUN[tab]}</p>
        <ChannelGridSkeleton tab={tab} />
      </div>
    );
  }

  if (!shown) {
    return query.isError ? (
      <GridMessage
        tone="error"
        title={`This channel's ${NOUN[tab]} couldn't load.`}
        detail={
          query.error.message || "The video source may be slow or unreachable."
        }
        action={
          <Button
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            {query.isFetching ? "Retrying…" : "Retry"}
          </Button>
        }
      />
    ) : (
      <GridMessage
        tone="empty"
        title={`No ${NOUN[tab]} here yet`}
        detail={`The video source lists no ${NOUN[tab]} for this channel.`}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {stale ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <IconClock size={16} className="shrink-0" />
          Showing a saved copy: the video source didn't answer.
        </p>
      ) : null}
      <ul className={tab === "shorts" ? SHORTS_GRID : VIDEO_GRID}>
        {videos.map((video) => (
          <li key={video.videoId}>
            <ChannelCard
              tab={tab}
              video={video}
              progress={progress.get(video.videoId)}
              signedIn={signedIn}
            />
          </li>
        ))}
      </ul>
      {query.isFetchingNextPage ? <ChannelGridSkeleton tab={tab} /> : null}
      <p aria-live="polite" className="sr-only">
        {query.isFetchingNextPage ? `Loading more ${NOUN[tab]}` : ""}
      </p>
      {isFetchNextPageError && !query.isFetchingNextPage ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 py-4 text-sm"
        >
          <span className="text-muted">More {NOUN[tab]} couldn't load.</span>
          <Button size="sm" onClick={() => void fetchNextPage()}>
            Retry
          </Button>
        </div>
      ) : null}
      <div ref={sentinelRef} aria-hidden="true" className="h-px" />
    </div>
  );
}
