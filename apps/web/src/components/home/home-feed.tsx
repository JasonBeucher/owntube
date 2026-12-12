"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { FeedEnd } from "@/components/home/feed-end";
import {
  type FeedView,
  GridControls,
  GridSkeleton,
  HomeGrid,
  useFeedView,
} from "@/components/home/home-grid";
import {
  ContinueWatchingRail,
  RailSkeleton,
  ShortsRail,
  VideoRail,
} from "@/components/home/home-rails";
import { planHomeRows } from "@/components/home/home-rows";
import { getTopic, type HomeTopic } from "@/components/home/home-topics";
import {
  useContinueWatching,
  useHomeFeed,
} from "@/components/home/use-home-feed";
import { useSearchResults } from "@/components/search/use-search-results";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";
import styles from "./home.module.css";

const SUBSCRIPTION_FEED_LIMIT = 24;
const SHORTS_LIMIT = 18;
const TRENDING_LIMIT = 24;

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
        Couldn't load videos.{" "}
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

type HomeProps = { region: string; signedIn: boolean };
type ViewProps = { view: FeedView; setView: (view: FeedView) => void };

function Heading({
  title,
  topic,
  personalized = false,
  videos,
  view,
  setView,
}: {
  title: string;
  topic?: HomeTopic;
  personalized?: boolean;
  videos: UnifiedVideo[];
} & ViewProps) {
  return (
    <div className={styles.toolbar}>
      <h2 className={styles.heading}>
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {topic ? (
            <path d={topic.path} />
          ) : personalized ? (
            <path d="M10 3c1.2 6.7 2.4 8 9 9-6.6 1-7.8 2.3-9 9-1.2-6.7-2.4-8-9-9 6.6-1 7.8-2.3 9-9M20 2v5m-2.5-2.5h5" />
          ) : (
            <path d="M21 6 13 14 9 10 2 17M14 6h7v7" />
          )}
        </svg>
        {title}
      </h2>
      {videos.length > 0 ? (
        <GridControls videos={videos} view={view} setView={setView} />
      ) : null}
    </div>
  );
}

function TopicFeed({
  topic,
  signedIn,
  ...display
}: { topic: HomeTopic; signedIn: boolean } & ViewProps) {
  const { query, videos, stale } = useSearchResults(topic.query);
  return (
    <>
      <Heading title={topic.label} topic={topic} videos={videos} {...display} />
      {query.isPending ? <GridSkeleton /> : null}
      {stale ? (
        <p className="text-sm text-warn">
          Showing saved results while the source is unavailable.
        </p>
      ) : null}
      {query.isError && !query.data ? (
        <FeedError
          message={query.error.message}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {query.data && !videos.length && !query.hasNextPage ? (
        <EmptyHome />
      ) : null}
      {videos.length ? (
        <HomeGrid
          videos={videos}
          view={display.view}
          signedIn={signedIn}
          eager
        />
      ) : null}
      <FeedEnd query={query} />
    </>
  );
}

export function HomeFeed({ region, signedIn }: HomeProps) {
  const topic = getTopic(useSearchParams().get("topic"));
  const { view, setView } = useFeedView();
  return (
    <div className={styles.page}>
      {topic ? (
        <TopicFeed
          key={topic.id}
          topic={topic}
          signedIn={signedIn}
          view={view}
          setView={setView}
        />
      ) : (
        <DiscoveryFeed
          region={region}
          signedIn={signedIn}
          view={view}
          setView={setView}
        />
      )}
    </div>
  );
}

function DiscoveryFeed({
  region,
  signedIn,
  view,
  setView,
}: HomeProps & ViewProps) {
  const { feed, videos, kind } = useHomeFeed(region);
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
  const extraPending =
    shorts.isPending ||
    (signedIn && (subscriptionFeed.isPending || trending.isPending));
  const splitGrid =
    extraPending ||
    rows.shorts.length > 0 ||
    rows.fromChannels.length > 0 ||
    rows.trending.length > 0;
  const picks = [...rows.forYou, ...rows.more];
  const empty =
    !splitGrid &&
    !continueWatching.pending &&
    !rows.continueWatching.length &&
    !picks.length &&
    feed.isSuccess &&
    !feed.hasNextPage;
  return (
    <>
      {continueWatching.pending ? (
        <ContinueWatchingRail />
      ) : rows.continueWatching.length > 0 ? (
        <ContinueWatchingRail items={rows.continueWatching} />
      ) : null}
      {feed.isError && !feed.isFetchNextPageError ? (
        <FeedError
          message={feed.error.message}
          retrying={feed.isFetching}
          onRetry={() => void feed.refetch()}
        />
      ) : null}
      {feed.isPending || picks.length > 0 ? (
        <Heading
          title={signedIn ? "For you" : "Trending now"}
          personalized={signedIn}
          videos={picks}
          view={view}
          setView={setView}
        />
      ) : null}
      {feed.isPending ? (
        <GridSkeleton />
      ) : picks.length > 0 ? (
        <HomeGrid
          videos={splitGrid ? rows.forYou : picks}
          view={view}
          signedIn={signedIn}
          recommended={personalized}
          eager
        />
      ) : null}
      {signedIn && subscriptionFeed.isPending ? (
        <RailSkeleton title="New from your channels" />
      ) : rows.fromChannels.length ? (
        <VideoRail
          title="New from your channels"
          seeAllHref="/subscriptions"
          videos={rows.fromChannels}
          signedIn={signedIn}
        />
      ) : null}
      {shorts.isPending ? (
        <RailSkeleton title="Shorts" orientation="portrait" />
      ) : rows.shorts.length ? (
        <ShortsRail videos={rows.shorts} />
      ) : null}
      {signedIn && trending.isPending ? (
        <RailSkeleton title="Trending now" />
      ) : rows.trending.length ? (
        <VideoRail
          title="Trending now"
          videos={rows.trending}
          meta="views"
          signedIn={signedIn}
        />
      ) : null}
      {splitGrid && rows.more.length ? (
        <section>
          <h2 className={styles.heading}>
            {personalized ? "More for you" : "More trending"}
          </h2>
          <HomeGrid
            videos={rows.more}
            view={view}
            signedIn={signedIn}
            recommended={personalized}
          />
        </section>
      ) : null}
      {empty ? <EmptyHome /> : null}
      <FeedEnd query={feed} />
    </>
  );
}
