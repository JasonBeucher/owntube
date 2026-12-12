"use client";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { planHomeRows } from "@/components/home/home-rows";
import { getTopic, type HomeTopic } from "@/components/home/home-topics";
import {
  useContinueWatching,
  useHomeFeed,
} from "@/components/home/use-home-feed";
import { useSearchResults } from "@/components/search/use-search-results";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";
import s from "./cinema.module.css";
import { Marquee, Shelf, VideoTile } from "./cinema-media";

type FeedRequest = {
  isPending: boolean;
  isError: boolean;
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
  refetch: () => unknown;
};

function Catalogue({
  feature,
  rest,
  signedIn,
  label,
  request,
  children,
}: {
  feature: UnifiedVideo[];
  rest: UnifiedVideo[];
  signedIn: boolean;
  label: string;
  request: FeedRequest;
  children?: ReactNode;
}) {
  return (
    <>
      <h1 className={s.reader}>{label}</h1>
      {feature.length ? (
        <Marquee videos={feature} signedIn={signedIn} label="Featured videos" />
      ) : request.isPending ? (
        <output className={s.loading}>Loading videos…</output>
      ) : (
        <div className={s.message}>
          {request.isError
            ? "Videos could not be loaded."
            : "No videos available."}{" "}
          <button type="button" onClick={() => void request.refetch()}>
            Refresh
          </button>
        </div>
      )}
      {children}
      {rest.length ? (
        <section className={s.gridSection} aria-label="More to watch">
          <div className={s.rowHeader}>
            <h2>More to watch</h2>
          </div>
          <div className={s.grid}>
            {rest.map((video) => (
              <VideoTile
                key={video.videoId}
                video={video}
                signedIn={signedIn}
              />
            ))}
          </div>
        </section>
      ) : null}
      {request.hasNextPage || request.isFetchNextPageError ? (
        <button
          type="button"
          className={s.more}
          disabled={request.isFetching}
          onClick={() => void request.fetchNextPage()}
        >
          {request.isFetching
            ? "Loading…"
            : request.isFetchNextPageError
              ? "Retry loading more videos"
              : "Load more videos"}
        </button>
      ) : null}
    </>
  );
}
function Topic({ topic, signedIn }: { topic: HomeTopic; signedIn: boolean }) {
  const { videos, query } = useSearchResults(topic.query);
  return (
    <Catalogue
      label={topic.label}
      feature={videos.slice(0, 5)}
      rest={videos.slice(15)}
      signedIn={signedIn}
      request={query}
    >
      <Shelf
        title={topic.label}
        videos={videos.slice(5, 15)}
        signedIn={signedIn}
      />
    </Catalogue>
  );
}
function Home({ region, signedIn }: { region: string; signedIn: boolean }) {
  const { videos, feed, kind } = useHomeFeed(region);
  const resume = useContinueWatching(signedIn);
  const shorts = trpc.shorts.feed.useQuery(
    { region, limit: 12, purpose: "shelf" },
    { staleTime: 300000, retry: false },
  );
  const subs = trpc.subscriptions.mergedFeedInfinite.useInfiniteQuery(
    { limit: 12 },
    {
      enabled: signedIn,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    },
  );
  const rows = planHomeRows({
    feed: videos,
    continueWatching: resume.items,
    shorts: shorts.data?.videos ?? [],
    fromChannels:
      subs.data?.pages[0]?.videos.filter((video) => !video.watched) ?? [],
    trending: [],
  });
  return (
    <Catalogue
      label="Home"
      request={feed}
      signedIn={signedIn}
      feature={rows.forYou}
      rest={rows.more.slice(10)}
    >
      <Shelf
        title="Continue watching"
        wide
        videos={rows.continueWatching}
        signedIn={signedIn}
      />
      <Shelf
        title={kind === "personalized" ? "Picked for you" : "Popular now"}
        videos={rows.more.slice(0, 10)}
        signedIn={signedIn}
      />
      <Shelf
        title="From your channels"
        wide
        videos={rows.fromChannels}
        signedIn={signedIn}
      />
      <Shelf title="Shorts" short videos={rows.shorts} signedIn={signedIn} />
    </Catalogue>
  );
}
export function CinemaFeed({
  region,
  signedIn,
}: {
  region: string;
  signedIn: boolean;
}) {
  const topic = getTopic(useSearchParams().get("topic"));
  return topic ? (
    <Topic key={topic.id} topic={topic} signedIn={signedIn} />
  ) : (
    <Home region={region} signedIn={signedIn} />
  );
}
