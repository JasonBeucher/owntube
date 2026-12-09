"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { HomeHero, type HomeHeroVariant } from "@/components/home/home-hero";
import { HomeMosaic } from "@/components/home/home-mosaic";
import { HomeShortsShelf } from "@/components/home/home-shorts-shelf";
import { HomeUpNext } from "@/components/home/home-up-next";
import { Button } from "@/components/ui/button";
import { RoomHeader } from "@/components/ui/room-header";
import {
  VideoDrift,
  VideoGrid,
  VideoList,
  VideoShelf,
} from "@/components/videos/video-grid";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLargeVideoGridColumnCount } from "@/hooks/use-large-video-grid-column-count";
import {
  DEFAULT_HOME_LAYOUT,
  type HomeLayout,
  isHomeLayout,
  SKY_BEHIND_LAYOUTS,
} from "@/lib/theme-appearance";
import { cn } from "@/lib/utils";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { useThemeStore } from "@/stores/theme-store";
import { trpc } from "@/trpc/react";

const PAGE_SIZE = 24;
/** Personalized pool (~15) + trending tail (~9) — hard stop for runaway fetches. */
const MAX_FEED_PAGES = 32;
const LOAD_MORE_SKELETON_COUNT = 9;
/** Videos in the Guide layout's "Up next" column. */
const UP_NEXT_COUNT = 5;
/** Videos per horizontal row in the Shelves layout. */
const SHELF_SIZE = 12;

/** Videos in the Theater layout's filmstrip. */
const FILMSTRIP_COUNT = 8;

/** Mosaic shows the featured video as its first tile, so it has no hero. */
const HERO_VARIANT: Record<HomeLayout, HomeHeroVariant | null> = {
  window: "window",
  panorama: "panorama",
  backdrop: "panel",
  shelves: "window",
  guide: "stacked",
  mosaic: null,
  theater: "theater",
  list: "stacked",
  drift: "panel",
};

function VideoBlock({
  layout,
  videos,
  featuredFirst = false,
}: {
  layout: HomeLayout;
  videos: UnifiedVideo[];
  featuredFirst?: boolean;
}) {
  switch (layout) {
    case "shelves":
      return <VideoShelf videos={videos} />;
    case "list":
      return <VideoList videos={videos} />;
    case "drift":
      return <VideoDrift videos={videos} />;
    case "mosaic":
      return <HomeMosaic videos={videos} featuredFirst={featuredFirst} />;
    default:
      return <VideoGrid videos={videos} size="large" />;
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    rows.push(items.slice(i, i + size));
  return rows;
}
const LOAD_MORE_SKELETON_KEYS = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
] as const;

type HomeFeedClientProps = {
  region: string;
  isAuthed: boolean;
};

function dedupeVideos(videos: UnifiedVideo[]): UnifiedVideo[] {
  const seen = new Set<string>();
  const out: UnifiedVideo[] = [];
  for (const v of videos) {
    if (seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    out.push(v);
  }
  return out;
}

function WorkSkeletons({ keys }: { keys: readonly string[] }) {
  return (
    <ul className="ot-video-grid ot-video-grid--large" aria-hidden>
      {keys.map((k) => (
        <li key={`work-skeleton-${k}`} className="space-y-3.5">
          <div className="aspect-video w-full animate-pulse rounded-[var(--radius-card)] bg-[hsl(var(--muted))]" />
          <div className="space-y-2 pr-8">
            <div className="h-3.5 w-11/12 bg-[hsl(var(--muted))]" />
            <div className="h-3.5 w-3/5 bg-[hsl(var(--muted))]" />
            <div className="h-3 w-2/5 bg-[hsl(var(--muted))]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function NowShowingSkeleton() {
  return (
    <div
      className="grid gap-7 lg:grid-cols-[minmax(0,2.1fr)_minmax(300px,1fr)] lg:items-end lg:gap-12"
      aria-hidden
    >
      <div className="aspect-video w-full animate-pulse rounded-[var(--radius-card)] bg-[hsl(var(--muted))]" />
      <div className="space-y-4 lg:pb-1">
        <div className="h-3 w-24 bg-[hsl(var(--muted))]" />
        <div className="h-8 w-full bg-[hsl(var(--muted))]" />
        <div className="h-8 w-2/3 bg-[hsl(var(--muted))]" />
        <div className="h-3.5 w-1/3 bg-[hsl(var(--muted))]" />
        <div className="h-11 w-28 bg-[hsl(var(--muted))]" />
      </div>
    </div>
  );
}

export function HomeFeedClient({ region, isAuthed }: HomeFeedClientProps) {
  const { measureRef, columnCount, columnWidthPx, containerWidthPx } =
    useLargeVideoGridColumnCount();
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreInFlightRef = useRef(false);
  const sentinelWasVisibleRef = useRef(false);
  const personalizedRefreshAttemptsRef = useRef(0);
  const queryRef = useRef<ReturnType<
    typeof trpc.feed.home.useInfiniteQuery
  > | null>(null);

  const feed = trpc.feed.home.useInfiniteQuery(
    { region, pageSize: PAGE_SIZE },
    {
      initialCursor: 0,
      getNextPageParam: (lastPage, allPages) => {
        if (!lastPage.hasMore || lastPage.videos.length === 0) {
          return undefined;
        }
        if (allPages.length >= MAX_FEED_PAGES) return undefined;
        // Advance by the count the server actually served, not by unique
        // videos shown: the 90s pool/tail caches can reorder between pages,
        // so a page may overlap previous ones. Overlap is deduped at render;
        // stopping on it would dead-end the scroll early.
        return allPages.reduce((n, p) => n + p.videos.length, 0);
      },
      placeholderData: (prev) => prev,
    },
  );
  queryRef.current = feed;

  const merged = useMemo(
    () => dedupeVideos(feed.data?.pages.flatMap((p) => p.videos) ?? []),
    [feed.data?.pages],
  );

  const lastPage = feed.data?.pages[feed.data.pages.length - 1];

  useEffect(() => {
    if (!lastPage?.refreshing) {
      personalizedRefreshAttemptsRef.current = 0;
      return;
    }
    if (personalizedRefreshAttemptsRef.current >= 6) return;

    const timeoutId = window.setTimeout(() => {
      if (feed.isFetching) return;
      personalizedRefreshAttemptsRef.current += 1;
      void feed.refetch();
    }, 2_000);
    return () => window.clearTimeout(timeoutId);
  }, [feed.isFetching, feed.refetch, lastPage?.refreshing]);

  const tryLoadMore = useCallback(() => {
    const q = queryRef.current;
    if (
      !q?.hasNextPage ||
      q.isFetchingNextPage ||
      loadMoreInFlightRef.current
    ) {
      return;
    }
    loadMoreInFlightRef.current = true;
    void q.fetchNextPage().finally(() => {
      loadMoreInFlightRef.current = false;
    });
  }, []);

  useEffect(() => {
    if (!feed.hasNextPage) return;
    const el = sentinelRef.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? false;
        const wasVisible = sentinelWasVisibleRef.current;
        sentinelWasVisibleRef.current = visible;
        if (visible && !wasVisible) tryLoadMore();
      },
      { root: null, rootMargin: "320px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      sentinelWasVisibleRef.current = false;
    };
  }, [feed.hasNextPage, tryLoadMore]);

  const isPersonalized = lastPage?.kind === "personalized";
  const roomIntro = useMemo(() => {
    if (!lastPage) return null;
    if (lastPage.kind === "personalized") {
      return lastPage.coldStart
        ? "Still learning what you like. Every video you watch reshapes this room."
        : "Selected on this server from the channels and topics you watch. Trending fills a small share.";
    }
    const where = `Trending in ${lastPage.region}${
      lastPage.category ? ` · ${lastPage.category}` : ""
    }.`;
    return isAuthed
      ? `${where} Watch a few videos and this room starts following your taste.`
      : `${where} Sign in to get a room selected from your own history.`;
  }, [lastPage, isAuthed]);

  const storedLayout = useThemeStore((state) => state.homeLayout);
  const hydrated = useHydrated();
  const layout: HomeLayout =
    hydrated && isHomeLayout(storedLayout) ? storedLayout : DEFAULT_HOME_LAYOUT;
  const skyBehind = SKY_BEHIND_LAYOUTS.has(layout);
  // With the sky behind the page, whole sections sit on panels (Backdrop);
  // Drift floats each card on its own panel, so only headers get one.
  const panelClass = layout === "backdrop" ? "ot-panel p-5 sm:p-8" : undefined;
  const headerPanelClass =
    layout === "drift" ? "ot-panel mb-8 p-5 sm:p-6 [&>header]:mb-0" : undefined;
  // Standalone blocks (shorts, states, skeletons) need a panel whenever the sky is behind.
  const blockPanelClass = skyBehind ? "ot-panel p-5 sm:p-8" : undefined;

  const [first, ...gridVideos] = merged;
  const isInitialLoading = feed.isPending && merged.length === 0;
  const isLoadingMore = feed.isFetchingNextPage;

  const excludeVideoIds = useMemo(() => merged.map((v) => v.videoId), [merged]);
  const leadCount =
    layout === "guide"
      ? UP_NEXT_COUNT
      : layout === "theater"
        ? FILMSTRIP_COUNT
        : 0;
  const leadVideos = gridVideos.slice(0, leadCount);
  const restVideos = gridVideos.slice(leadCount);
  const topCount =
    layout === "shelves"
      ? SHELF_SIZE
      : layout === "list"
        ? 10
        : layout === "mosaic"
          ? 15
          : Math.min(restVideos.length, 2 * columnCount);
  const topVideos = restVideos.slice(0, topCount);
  const bottomVideos = restVideos.slice(topCount);
  const bottomRows =
    layout === "shelves" ? chunk(bottomVideos, SHELF_SIZE) : [bottomVideos];
  const heroVariant = HERO_VARIANT[layout];
  const mainTitle = isPersonalized ? "For you" : "Trending";
  const moreTitle = isPersonalized ? "More for you" : "More trending";
  const reachedEnd =
    !feed.hasNextPage && !isInitialLoading && merged.length > 0;
  // Mosaic has no hero: its first tile is the featured video, so the room
  // must render even when the feed holds that single video.
  const showMainRoom =
    restVideos.length > 0 || (layout === "mosaic" && Boolean(first));

  return (
    <div
      className={cn(
        "flex flex-col gap-18",
        layout === "list" && "mx-auto w-full max-w-[960px]",
      )}
    >
      {/* Off-screen probe that resolves the grid's real column count/width
          (inside the same padding as panels in the Backdrop layout). */}
      <div
        className={cn("-mb-18 h-0", blockPanelClass && "px-5 sm:px-8")}
        aria-hidden
      >
        <ul
          ref={measureRef}
          className="ot-video-grid ot-video-grid--large pointer-events-none invisible m-0 h-0 p-0"
        />
      </div>

      {isInitialLoading ? (
        <>
          <div className={blockPanelClass}>
            <NowShowingSkeleton />
          </div>
          <section aria-hidden className={blockPanelClass}>
            <div className="mb-8 h-7 w-40 bg-[hsl(var(--muted))]" />
            <WorkSkeletons keys={LOAD_MORE_SKELETON_KEYS.slice(0, 4)} />
          </section>
        </>
      ) : null}

      {feed.isError ? (
        <div
          role="alert"
          className={cn(
            "flex flex-wrap items-center justify-between gap-4 border-y border-[hsl(var(--border))] py-5",
            blockPanelClass,
          )}
        >
          <p className="text-sm">
            {feed.error.message || "Could not load the feed."}{" "}
            <span className="text-[hsl(var(--muted-foreground))]">
              The upstream instance may be slow or unreachable.
            </span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void feed.refetch()}
            disabled={feed.isFetching}
          >
            {feed.isFetching ? "Retrying…" : "Retry"}
          </Button>
        </div>
      ) : null}

      {first && layout === "guide" ? (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
          <HomeHero video={first} variant="stacked" />
          <HomeUpNext videos={leadVideos} />
        </div>
      ) : first && heroVariant ? (
        <HomeHero video={first} variant={heroVariant} />
      ) : null}

      {layout === "theater" && leadVideos.length > 0 ? (
        <section aria-labelledby="filmstrip-title" className="-mt-10">
          <h2
            id="filmstrip-title"
            className="mb-3 flex items-center gap-2.5 font-pixel text-sm uppercase tracking-wider"
          >
            Up next
          </h2>
          <VideoShelf
            videos={leadVideos}
            itemClassName="w-[clamp(220px,17vw,300px)]"
          />
        </section>
      ) : null}

      {showMainRoom ? (
        <>
          <section aria-labelledby="room-main" className={panelClass}>
            <div className={headerPanelClass}>
              <RoomHeader
                id="room-main"
                number={1}
                title={mainTitle}
                aside={`${merged.length} video${merged.length === 1 ? "" : "s"}`}
                intro={roomIntro}
              />
            </div>
            <VideoBlock
              layout={layout}
              videos={
                layout === "mosaic" && first ? [first, ...topVideos] : topVideos
              }
              featuredFirst={layout === "mosaic"}
            />
          </section>
          <div className={cn(blockPanelClass, "empty:hidden")}>
            <HomeShortsShelf
              region={region}
              columnCount={columnCount}
              columnWidthPx={columnWidthPx}
              containerWidthPx={containerWidthPx}
              excludeVideoIds={excludeVideoIds}
            />
          </div>
          {bottomRows.map((row, index) =>
            row.length > 0 ? (
              <section
                key={row[0]?.videoId}
                aria-labelledby={`room-more-${index}`}
                className={panelClass}
              >
                <div className={headerPanelClass}>
                  <RoomHeader
                    id={`room-more-${index}`}
                    number={3 + index}
                    title={index === 0 ? moreTitle : "Keep exploring"}
                  />
                </div>
                <VideoBlock layout={layout} videos={row} />
              </section>
            ) : null,
          )}
        </>
      ) : first ? (
        feed.hasNextPage ? (
          <p
            className={cn(
              "text-sm text-[hsl(var(--muted-foreground))]",
              blockPanelClass,
            )}
          >
            Scroll to load more rows.
          </p>
        ) : null
      ) : !isInitialLoading && !feed.isError ? (
        <div
          className={cn(
            "border-y border-[hsl(var(--border))] py-16 text-center",
            blockPanelClass,
          )}
        >
          <p className="text-sm font-semibold">Nothing to show yet.</p>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            The upstream instance returned no videos. Try{" "}
            <Link href="/trending" className="underline underline-offset-2">
              Explore
            </Link>{" "}
            or search for something.
          </p>
        </div>
      ) : null}

      {feed.hasNextPage ? (
        <div
          ref={sentinelRef}
          className="-mt-18 h-4 w-full shrink-0"
          aria-hidden
        />
      ) : null}

      {isLoadingMore ? (
        <div className={cn("-mt-8", blockPanelClass)} aria-live="polite">
          <WorkSkeletons
            keys={LOAD_MORE_SKELETON_KEYS.slice(0, LOAD_MORE_SKELETON_COUNT)}
          />
          <span className="sr-only">Loading more videos…</span>
        </div>
      ) : null}

      {reachedEnd ? (
        <p
          className={cn(
            "flex items-center gap-4 text-xs text-[hsl(var(--muted-foreground))]",
            blockPanelClass,
          )}
        >
          <span className="h-px flex-1 bg-[hsl(var(--border))]" aria-hidden />
          End of the feed.
          <Link
            href="/trending"
            className="font-medium text-[hsl(var(--foreground))] underline underline-offset-2"
          >
            Explore trending
          </Link>
          <span className="h-px flex-1 bg-[hsl(var(--border))]" aria-hidden />
        </p>
      ) : null}
    </div>
  );
}
