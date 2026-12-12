"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  HomeMarquee,
  HomeMarqueeSkeleton,
} from "@/components/home/home-marquee";
import { HomeMoreGrid } from "@/components/home/home-more-grid";
import {
  ChannelsRail,
  ContinueWatchingRail,
  RailSkeleton,
  ShortsRail,
  VideoRail,
} from "@/components/home/home-rails";
import { HOME_ROW_LIMITS, planHomeRows } from "@/components/home/home-rows";
import {
  getTopic,
  type HomeTopic,
  TOPICS,
} from "@/components/home/home-topics";
import {
  useContinueWatching,
  useHomeFeed,
} from "@/components/home/use-home-feed";
import { useSearchResults } from "@/components/search/use-search-results";
import { Button } from "@/components/ui/button";
import { ChipLink } from "@/components/ui/chip";
import { IconSearch, IconWarning } from "@/components/ui/icons";
import { trpc } from "@/trpc/react";

const SUBSCRIPTION_FEED_LIMIT = 24;
const THEME_ROWS = 6;
/** While themes are being built, their rows fill in; look again this often. */
const THEME_BUILD_REFRESH_MS = 60_000;
const SHORTS_LIMIT = 18;
const TRENDING_LIMIT = 24;
const CHANNELS_LIMIT = 30;
/** Shorts and trending change slowly; keep them for a while between visits. */
const SLOW_ROW_STALE_MS = 5 * 60_000;
/** Search results a topic shows in its feature before the grid. */
const TOPIC_FEATURED = 5;

function shouldRetry(failureCount: number, error: { data?: unknown }) {
  const code =
    typeof error.data === "object" && error.data && "code" in error.data
      ? error.data.code
      : null;
  return code !== "TOO_MANY_REQUESTS" && failureCount < 1;
}

function FeedError({
  title,
  message,
  retrying,
  onRetry,
}: {
  title: string;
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
        {title}{" "}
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

function EmptyFeed({ text }: { text: string }) {
  return (
    <div className="gutter flex flex-col items-center gap-2 py-24 text-center">
      <h2 className="font-display text-h2 font-bold">Nothing to show yet</h2>
      <p className="max-w-md text-md text-muted">{text}</p>
      <Button asChild variant="primary" className="mt-4">
        <Link href="/search">Search</Link>
      </Button>
    </div>
  );
}

/**
 * Home, then the quick searches. Each of those chips says it is a search: the
 * video sources have no categories to offer.
 */
function TopicChips({ topic }: { topic: HomeTopic | undefined }) {
  return (
    <nav
      aria-label="Browse"
      className="gutter gutter-scroll no-scrollbar relative flex gap-2 overflow-x-auto pt-2 pb-5 md:pt-1"
    >
      <ChipLink href="/" selected={!topic}>
        Home
      </ChipLink>
      {TOPICS.map((entry) => (
        <ChipLink
          key={entry.id}
          href={`/?topic=${entry.id}`}
          selected={topic?.id === entry.id}
        >
          <IconSearch size={14} />
          <span className="sr-only">Search: </span>
          {entry.label}
        </ChipLink>
      ))}
    </nav>
  );
}

/** A quick search laid out like the home: a feature, then a grid. */
function TopicFeed({
  topic,
  signedIn,
}: {
  topic: HomeTopic;
  signedIn: boolean;
}) {
  const { query, videos, retry } = useSearchResults(topic.query);
  const searchHref = `/search?q=${encodeURIComponent(topic.query)}`;

  return (
    <>
      <header className="gutter mb-5 flex flex-col gap-1">
        <h1 className="font-display text-h1 font-bold">{topic.label}</h1>
        <p className="text-md text-muted">
          A search for “{topic.query}” on your video sources.{" "}
          <Link
            href={searchHref}
            className="font-semibold text-fg underline-offset-4 hover:underline"
          >
            Open in Search
          </Link>
        </p>
      </header>
      {videos.length > 0 ? (
        <HomeMarquee
          videos={videos.slice(0, TOPIC_FEATURED)}
          signedIn={signedIn}
          recommended={false}
          label={`${topic.label} results`}
        />
      ) : query.isPending ? (
        <HomeMarqueeSkeleton />
      ) : query.isError ? (
        <FeedError
          title="This search couldn't load."
          message={query.error.message}
          retrying={query.isFetching}
          onRetry={retry}
        />
      ) : (
        <EmptyFeed text="The video sources found nothing for this search." />
      )}
      {videos.length > TOPIC_FEATURED ? (
        <div className="mt-7">
          <HomeMoreGrid
            title="More results"
            videos={videos.slice(TOPIC_FEATURED)}
            signedIn={signedIn}
            recommended={false}
            hasNextPage={query.hasNextPage}
            isFetchingNextPage={query.isFetchingNextPage}
            isFetching={query.isFetching}
            fetchNextPage={query.fetchNextPage}
          />
        </div>
      ) : null}
    </>
  );
}

/**
 * The home rows: picks from the feed in a feature, then history,
 * recommendations, the themes of the subscriptions (or their latest videos
 * without a local LLM), discoveries, Shorts and trending, then the rest of the
 * feed as a grid. Rows a visitor without an account can't have are left out;
 * each row shows a placeholder while its source loads and disappears when
 * empty.
 */
function MainFeed({ region, signedIn }: { region: string; signedIn: boolean }) {
  const { feed, videos, kind, coldStart } = useHomeFeed(region);
  const continueWatching = useContinueWatching(signedIn);
  const themeRows = trpc.themes.rows.useQuery(
    { limitThemes: THEME_ROWS, perRow: HOME_ROW_LIMITS.theme },
    {
      enabled: signedIn,
      staleTime: SLOW_ROW_STALE_MS,
      retry: shouldRetry,
      refetchInterval: (query) =>
        query.state.data?.running ? THEME_BUILD_REFRESH_MS : false,
    },
  );
  const discovery = trpc.themes.discovery.useQuery(
    { limit: HOME_ROW_LIMITS.discover },
    {
      enabled: signedIn && themeRows.data?.enabled === true,
      staleTime: SLOW_ROW_STALE_MS,
      retry: shouldRetry,
    },
  );
  // Theme rows replace the subscriptions row; without them (no local LLM, or
  // nothing classified yet) the home keeps it.
  const themesShown = (themeRows.data?.rows.length ?? 0) > 0;
  const subscriptionFeed =
    trpc.subscriptions.mergedFeedInfinite.useInfiniteQuery(
      { limit: SUBSCRIPTION_FEED_LIMIT },
      {
        enabled: signedIn && !themeRows.isPending && !themesShown,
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

  const fromChannels = themesShown
    ? undefined
    : subscriptionFeed.data?.pages[0]?.videos;
  const themes = themeRows.data?.rows;
  const rows = useMemo(
    () =>
      planHomeRows({
        feed: videos,
        continueWatching: continueWatching.items,
        themes: themes ?? [],
        fromChannels: fromChannels?.filter((video) => !video.watched) ?? [],
        discover: discovery.data?.videos ?? [],
        shorts: shorts.data?.videos ?? [],
        trending: trending.data?.videos ?? [],
      }),
    [
      videos,
      continueWatching.items,
      themes,
      fromChannels,
      discovery.data,
      shorts.data,
      trending.data,
    ],
  );

  const personalized = kind === "personalized";
  const feedPending = feed.isPending;
  const nothingAtAll =
    !feedPending &&
    !feed.isError &&
    rows.featured.length === 0 &&
    !shorts.isPending &&
    rows.shorts.length === 0;

  const forYouSubtitle = personalized
    ? coldStart
      ? "Still learning what you like. Every video you watch shapes this row."
      : undefined
    : `Popular in ${region} right now. Sign in for picks from your own history.`;

  return (
    <>
      <h1 className="sr-only">Home</h1>
      {rows.featured.length > 0 ? (
        <HomeMarquee
          videos={rows.featured}
          signedIn={signedIn}
          recommended={personalized}
          label={personalized ? "Picked for you" : "Popular now"}
        />
      ) : feedPending ? (
        <HomeMarqueeSkeleton />
      ) : null}

      <div className="mt-4 flex flex-col gap-9 md:gap-11">
        {feed.isError ? (
          <FeedError
            title="Recommendations couldn't load."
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

        {feedPending ? (
          <RailSkeleton title={signedIn ? "For you" : "Trending"} />
        ) : rows.forYou.length > 0 ? (
          <VideoRail
            title={personalized ? "For you" : "Trending"}
            subtitle={forYouSubtitle}
            videos={rows.forYou}
            meta={personalized ? "date" : "views"}
            signedIn={signedIn}
            recommended={personalized}
          />
        ) : null}

        {signedIn ? (
          themeRows.isPending ? (
            <RailSkeleton title="From your channels" />
          ) : themesShown ? (
            rows.themes.map((row) => (
              <VideoRail
                key={row.theme.id}
                title={row.theme.name}
                seeAllHref={`/themes/${row.theme.id}`}
                videos={row.videos}
                signedIn={signedIn}
              />
            ))
          ) : subscriptionFeed.isPending ? (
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

        {rows.discover.length > 0 ? (
          <VideoRail
            title="Discover"
            subtitle="Picked by your local AI from your themes"
            videos={rows.discover}
            meta="views"
            signedIn={signedIn}
            recommended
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

        {nothingAtAll ? (
          <EmptyFeed text="The video sources returned nothing for now. Try again in a moment, or look something up." />
        ) : null}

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
    </>
  );
}

/** The home page, or one of its quick searches (`?topic=`). */
export function HomeFeed({
  region,
  signedIn,
  topicId,
}: {
  region: string;
  signedIn: boolean;
  topicId: string | null;
}) {
  const topic = getTopic(topicId);
  return (
    <div className="flex flex-col pb-6">
      <TopicChips topic={topic} />
      {topic ? (
        <TopicFeed key={topic.id} topic={topic} signedIn={signedIn} />
      ) : (
        <MainFeed region={region} signedIn={signedIn} />
      )}
    </div>
  );
}
