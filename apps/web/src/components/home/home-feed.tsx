"use client";

import Link from "next/link";
import { useMemo } from "react";
import { HomeHero, HomeHeroSkeleton } from "@/components/home/home-hero";
import { HomeMoreGrid } from "@/components/home/home-more-grid";
import {
  ChannelsRail,
  ContinueWatchingRail,
  RailSkeleton,
  ShortsRail,
  VideoRail,
} from "@/components/home/home-rails";
import { planHomeRows } from "@/components/home/home-rows";
import {
  useContinueWatching,
  useHomeFeed,
} from "@/components/home/use-home-feed";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

const SUBSCRIPTION_FEED_LIMIT = 24;
const SHORTS_LIMIT = 18;
const TRENDING_LIMIT = 24;
const CHANNELS_LIMIT = 30;
/** Shorts and trending change slowly; keep them for a while between visits. */
const SLOW_ROW_STALE_MS = 5 * 60_000;

function shouldRetry(failureCount: number, error: { data?: unknown }) {
  const code =
    typeof error.data === "object" && error.data && "code" in error.data
      ? error.data.code
      : null;
  return code !== "TOO_MANY_REQUESTS" && failureCount < 1;
}

function FeedError({
  message,
  retrying,
  onRetry,
}: {
  message: string;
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
        Recommendations couldn't load.{" "}
        <span className="text-muted">
          {message || "The video source may be slow or unreachable."}
        </span>
      </p>
      <Button size="sm" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}

function EmptyHome() {
  return (
    <div className="gutter flex flex-col items-center gap-2 py-24 text-center">
      <h2 className="font-display text-h2 font-bold">Nothing to show yet</h2>
      <p className="max-w-md text-md text-muted">
        The video sources returned nothing for now. Try again in a moment, or
        look something up.
      </p>
      <Button asChild variant="primary" className="mt-4">
        <Link href="/search">Search</Link>
      </Button>
    </div>
  );
}

/**
 * The home page: a featured video, then rows from history, subscriptions,
 * recommendations, Shorts and trending, then the rest of the feed as a
 * grid. Rows a visitor without an account can't have are left out; each row
 * shows a placeholder while its source loads and disappears when empty.
 */
export function HomeFeed({
  region,
  signedIn,
}: {
  region: string;
  signedIn: boolean;
}) {
  const { feed, videos, kind, coldStart } = useHomeFeed(region);
  const continueWatching = useContinueWatching(signedIn);
  const subscriptionFeed =
    trpc.subscriptions.mergedFeedInfinite.useInfiniteQuery(
      { limit: SUBSCRIPTION_FEED_LIMIT },
      {
        enabled: signedIn,
        getNextPageParam: (page) => page.nextCursor ?? undefined,
      },
    );
  const shorts = trpc.shorts.feed.useQuery(
    { region, limit: SHORTS_LIMIT, purpose: "shelf" },
    { staleTime: SLOW_ROW_STALE_MS, retry: shouldRetry },
  );
  // Without an account the feed already is regional trending.
  const trending = trpc.trending.list.useQuery(
    { region, limit: TRENDING_LIMIT },
    { enabled: signedIn, staleTime: SLOW_ROW_STALE_MS, retry: shouldRetry },
  );
  const channels = trpc.subscriptions.listSidebar.useQuery(
    { limit: CHANNELS_LIMIT },
    { enabled: signedIn },
  );

  const fromChannels = subscriptionFeed.data?.pages[0]?.videos;
  const rows = useMemo(
    () =>
      planHomeRows({
        feed: videos,
        continueWatching: continueWatching.items,
        fromChannels: fromChannels?.filter((video) => !video.watched) ?? [],
        shorts: shorts.data?.videos ?? [],
        trending: trending.data?.videos ?? [],
      }),
    [videos, continueWatching.items, fromChannels, shorts.data, trending.data],
  );

  const personalized = kind === "personalized";
  const feedPending = feed.isPending;
  const nothingAtAll =
    !feedPending &&
    !feed.isError &&
    rows.hero === null &&
    !shorts.isPending &&
    rows.shorts.length === 0;

  const forYouSubtitle = personalized
    ? coldStart
      ? "Still learning what you like. Every video you watch shapes this row."
      : undefined
    : `Popular in ${region} right now. Sign in for picks from your own history.`;

  return (
    <div className="flex flex-col pb-6">
      <h1 className="sr-only">Home</h1>
      {rows.hero ? (
        <HomeHero
          video={rows.hero}
          signedIn={signedIn}
          recommended={personalized}
        />
      ) : feedPending ? (
        <HomeHeroSkeleton />
      ) : (
        // Room for the header the hero would otherwise run under.
        <div className="h-20 md:h-28" />
      )}

      <div
        className={cn(
          "relative mt-7 flex flex-col gap-9 md:gap-11",
          // On wide screens the first row tucks under the hero's faded edge.
          rows.hero || feedPending ? "md:-mt-[72px]" : "md:mt-0",
        )}
      >
        {feed.isError ? (
          <FeedError
            message={feed.error.message}
            retrying={feed.isFetching}
            onRetry={() => void feed.refetch()}
          />
        ) : null}

        {signedIn ? (
          continueWatching.pending ? (
            <RailSkeleton title="Continue watching" />
          ) : rows.continueWatching.length > 0 ? (
            <ContinueWatchingRail items={rows.continueWatching} />
          ) : null
        ) : null}

        {signedIn ? (
          subscriptionFeed.isPending ? (
            <RailSkeleton title="New from your channels" />
          ) : rows.fromChannels.length > 0 ? (
            <VideoRail
              title="New from your channels"
              seeAllHref="/subscriptions"
              videos={rows.fromChannels}
              signedIn={signedIn}
            />
          ) : null
        ) : null}

        {feedPending ? (
          <RailSkeleton title={signedIn ? "For you" : "Trending"} />
        ) : rows.forYou.length > 0 ? (
          <VideoRail
            title={personalized ? "For you" : "Trending"}
            subtitle={forYouSubtitle}
            videos={rows.forYou}
            meta={personalized ? "reason" : "views"}
            signedIn={signedIn}
            recommended={personalized}
          />
        ) : null}

        {shorts.isPending ? (
          <RailSkeleton title="Shorts" orientation="portrait" />
        ) : rows.shorts.length > 0 ? (
          <ShortsRail videos={rows.shorts} />
        ) : null}

        {signedIn ? (
          trending.isPending ? (
            <RailSkeleton title="Trending" />
          ) : rows.trending.length > 0 ? (
            <VideoRail
              title="Trending"
              subtitle={`Popular in ${region} right now`}
              videos={rows.trending}
              meta="views"
              signedIn={signedIn}
            />
          ) : null
        ) : null}

        {signedIn ? (
          channels.isPending ? (
            <RailSkeleton title="Your channels" orientation="channel" />
          ) : channels.data && channels.data.length > 0 ? (
            <ChannelsRail channels={channels.data} />
          ) : null
        ) : null}

        {nothingAtAll ? <EmptyHome /> : null}

        {feedPending ? null : (
          <HomeMoreGrid
            title={personalized ? "More for you" : "More trending"}
            videos={rows.more}
            signedIn={signedIn}
            recommended={personalized}
            hasNextPage={feed.hasNextPage}
            isFetchingNextPage={feed.isFetchingNextPage}
            isFetching={feed.isFetching}
            fetchNextPage={feed.fetchNextPage}
          />
        )}
      </div>
    </div>
  );
}
