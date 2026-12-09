"use client";

import Link from "next/link";
import { type ReactNode, useMemo } from "react";
import { RoomHeader } from "@/components/ui/room-header";
import { VideoCardShort } from "@/components/videos/video-card";
import {
  computeHomeShortsShelfLayout,
  LARGE_VIDEO_GRID_COLUMN_GAP_PX,
} from "@/lib/video-grid-columns";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

const SHORTS_SHELF_FETCH_LIMIT = 18;
const SHORTS_SHELF_STALE_MS = 5 * 60_000;
const SKELETON_SLOT_KEYS = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
] as const;

type HomeShortsShelfProps = {
  region: string;
  columnCount: number;
  columnWidthPx: number;
  containerWidthPx: number;
  excludeVideoIds?: readonly string[];
};

function shortCardProps(v: UnifiedVideo) {
  return {
    href: `/shorts?v=${encodeURIComponent(v.videoId)}`,
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId,
    channelName: v.channelName,
    channelHref: v.channelId
      ? `/channel/${encodeURIComponent(v.channelId)}`
      : undefined,
    thumbnailUrl: v.thumbnailUrl,
    durationSeconds: v.durationSeconds,
    viewCount: v.viewCount,
    publishedText: v.publishedText,
    publishedAt: v.publishedAt,
    layout: "shelf" as const,
  };
}

function HomeShortsShelfRow({ children }: { children: ReactNode }) {
  return (
    <ul
      className="flex w-full list-none flex-nowrap"
      style={{ gap: LARGE_VIDEO_GRID_COLUMN_GAP_PX }}
    >
      {children}
    </ul>
  );
}

function HomeShortsShelfSkeleton({
  slots,
  shortWidthPx,
}: {
  slots: number;
  shortWidthPx: number;
}) {
  return (
    <HomeShortsShelfRow>
      {SKELETON_SLOT_KEYS.slice(0, slots).map((k) => (
        <li
          key={`shorts-skeleton-${k}`}
          className="shrink-0"
          style={{ width: shortWidthPx }}
        >
          <div className="aspect-[9/16] w-full animate-pulse rounded-[var(--radius-card)] bg-[hsl(var(--muted))]" />
          <div className="mt-3 h-3.5 w-4/5 bg-[hsl(var(--muted))]" />
        </li>
      ))}
    </HomeShortsShelfRow>
  );
}

export function HomeShortsShelf({
  region,
  columnCount,
  columnWidthPx,
  containerWidthPx,
  excludeVideoIds = [],
}: HomeShortsShelfProps) {
  const { displayCount, shortWidthPx } = useMemo(
    () =>
      computeHomeShortsShelfLayout(
        columnCount,
        columnWidthPx,
        containerWidthPx,
      ),
    [columnCount, columnWidthPx, containerWidthPx],
  );
  // The shelf only excludes home-feed video IDs (to avoid duplicates with
  // long-form rows). Previously-seen shorts from /shorts are NOT excluded here:
  // the shelf should always show available content rather than going empty.
  const excludeSet = useMemo(
    () => new Set([...excludeVideoIds]),
    [excludeVideoIds],
  );

  const serverExcludeVideoIds = useMemo(
    () =>
      excludeVideoIds.length > 200
        ? [...excludeVideoIds].slice(-200)
        : excludeVideoIds,
    [excludeVideoIds],
  );

  const shortsQuery = trpc.shorts.feed.useQuery(
    {
      region,
      limit: SHORTS_SHELF_FETCH_LIMIT,
      purpose: "shelf",
      excludeVideoIds:
        serverExcludeVideoIds.length > 0
          ? (serverExcludeVideoIds as string[])
          : undefined,
    },
    {
      enabled: true,
      staleTime: SHORTS_SHELF_STALE_MS,
      refetchOnWindowFocus: false,
      refetchOnMount: true,
      retry: (failureCount, error) => {
        if (error.data?.code === "TOO_MANY_REQUESTS") return false;
        return failureCount < 1;
      },
    },
  );

  const videos = useMemo(() => {
    const raw = shortsQuery.data?.videos ?? [];
    return raw.filter((v) => !excludeSet.has(v.videoId)).slice(0, displayCount);
  }, [shortsQuery.data?.videos, excludeSet, displayCount]);

  if (shortsQuery.isPending) {
    return (
      <section aria-busy="true" aria-labelledby="room-shorts">
        <RoomHeader id="room-shorts" number={2} title="Shorts" />
        <HomeShortsShelfSkeleton
          slots={displayCount}
          shortWidthPx={shortWidthPx}
        />
      </section>
    );
  }

  if (shortsQuery.isError || videos.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="room-shorts">
      <RoomHeader
        id="room-shorts"
        number={2}
        title="Shorts"
        aside={
          <Link
            href="/shorts"
            className="font-medium text-[hsl(var(--foreground))] underline decoration-[hsl(var(--border))] underline-offset-4 hover:decoration-current"
          >
            Watch all Shorts
          </Link>
        }
      />
      <HomeShortsShelfRow>
        {videos.map((v) => (
          <li
            key={v.videoId}
            className="min-w-0 shrink-0"
            style={{ width: shortWidthPx }}
          >
            <VideoCardShort {...shortCardProps(v)} />
          </li>
        ))}
      </HomeShortsShelfRow>
    </section>
  );
}
