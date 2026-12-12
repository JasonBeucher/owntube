"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { Story } from "@/components/folio/folio-story";
import { formatTimeLeft } from "@/components/home/home-rows";
import { getTopic, type HomeTopic } from "@/components/home/home-topics";
import {
  useContinueWatching,
  useHomeFeed,
} from "@/components/home/use-home-feed";
import { mergeSearchVideos } from "@/components/search/search-results";
import { useSearchResults } from "@/components/search/use-search-results";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";
import s from "./folio.module.css";

type QueryState = {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  isFetchNextPageError: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => unknown;
  refetch: () => unknown;
};
function Desk({
  name,
  children,
  href,
}: {
  name: string;
  children: ReactNode;
  href?: string;
}) {
  return (
    <section className={s.desk} aria-label={name}>
      <div className={s.rule}>
        <h2>{name}</h2>
        {href ? <Link href={href}>View all ↗</Link> : null}
      </div>
      <div className={s.tiles}>{children}</div>
    </section>
  );
}

function Edition({
  videos,
  title,
  query,
  signedIn,
  children,
}: {
  videos: UnifiedVideo[];
  title: string;
  query: QueryState;
  signedIn: boolean;
  children?: ReactNode;
}) {
  const unique = useMemo(() => mergeSearchVideos([{ videos }]), [videos]);
  const [lead, ...rest] = unique;
  return (
    <>
      {query.isPending ? (
        <output className={s.loading}>Loading this edition…</output>
      ) : null}
      {query.isError && !query.isFetchNextPageError ? (
        <div className={s.notice} role="alert">
          Videos could not be loaded.{" "}
          <button type="button" onClick={() => void query.refetch()}>
            Try again
          </button>
        </div>
      ) : null}
      {lead ? (
        <div className={s.spread}>
          <section aria-label={title} className={s.cover}>
            <div className={s.slug}>
              <span />
              {title}
            </div>
            <Story video={lead} variant="lead" signedIn={signedIn} />
          </section>
          {rest.length ? (
            <section className={s.index} aria-label="The shortlist">
              <div className={s.indexTitle}>
                <h2>The shortlist</h2>
                <span aria-hidden="true">↘</span>
              </div>
              {rest.slice(0, 4).map((video) => (
                <Story
                  key={video.videoId}
                  video={video}
                  variant="brief"
                  signedIn={signedIn}
                />
              ))}
            </section>
          ) : null}
        </div>
      ) : !query.isPending && !query.isError ? (
        <p className={s.notice}>
          No videos in this edition yet.{" "}
          <Link href="/search">Search videos ↗</Link>
        </p>
      ) : null}
      {children}
      {rest.length > 4 ? (
        <Desk name="More to watch">
          {rest.slice(4).map((video) => (
            <Story key={video.videoId} video={video} signedIn={signedIn} />
          ))}
        </Desk>
      ) : null}
      {query.hasNextPage ? (
        <button
          type="button"
          className={s.more}
          disabled={query.isFetching}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetching
            ? "Loading…"
            : query.isFetchNextPageError
              ? "Retry loading more videos"
              : "Load more videos ↓"}
        </button>
      ) : null}
    </>
  );
}

function TopicEdition({
  topic,
  signedIn,
}: {
  topic: HomeTopic;
  signedIn: boolean;
}) {
  const { query, videos, stale } = useSearchResults(topic.query);
  return (
    <>
      {stale ? <p className={s.notice}>Showing cached results.</p> : null}
      <Edition
        title={topic.label}
        query={query}
        videos={videos}
        signedIn={signedIn}
      />
    </>
  );
}

function FrontPage({
  region,
  signedIn,
}: {
  region: string;
  signedIn: boolean;
}) {
  const { feed, videos, kind } = useHomeFeed(region);
  const resume = useContinueWatching(signedIn);
  const shorts = trpc.shorts.feed.useQuery(
    { region, limit: 8, purpose: "shelf" },
    { staleTime: 300000, retry: false },
  );
  const subs = trpc.subscriptions.mergedFeedInfinite.useInfiniteQuery(
    { limit: 12 },
    {
      enabled: signedIn,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    },
  );
  const resumed = new Set(resume.items.map((video) => video.videoId));
  const recent =
    subs.data?.pages[0]?.videos
      .filter((video) => !video.watched && !resumed.has(video.videoId))
      .slice(0, 4) ?? [];
  const edition = videos.filter(
    (video) =>
      !resumed.has(video.videoId) &&
      !recent.some((sub) => sub.videoId === video.videoId),
  );
  return (
    <Edition
      query={feed}
      title={kind === "personalized" ? "Picked for you" : "In focus"}
      videos={edition}
      signedIn={signedIn}
    >
      {resume.items.length ? (
        <Desk name="Continue watching" href="/library">
          {resume.items.slice(0, 4).map((video) => (
            <Story
              key={video.videoId}
              video={video}
              signedIn={false}
              progress={video.progress}
              remaining={
                video.remainingSeconds !== null
                  ? formatTimeLeft(video.remainingSeconds)
                  : undefined
              }
            />
          ))}
        </Desk>
      ) : null}
      {recent.length ? (
        <Desk name="From your channels" href="/subscriptions">
          {recent.map((video) => (
            <Story key={video.videoId} video={video} signedIn={signedIn} />
          ))}
        </Desk>
      ) : null}
      {shorts.data?.videos.length ? (
        <Desk name="Shorts" href="/shorts">
          {shorts.data.videos.slice(0, 4).map((video) => (
            <Story
              key={video.videoId}
              video={video}
              short
              signedIn={signedIn}
            />
          ))}
        </Desk>
      ) : null}
    </Edition>
  );
}

export function FolioFeed({
  region,
  signedIn,
}: {
  region: string;
  signedIn: boolean;
}) {
  const topic = getTopic(useSearchParams().get("topic"));
  return (
    <div className={s.measure}>
      <h1 className={s.reader}>{topic?.label ?? "Front page"}</h1>
      {topic ? (
        <TopicEdition key={topic.id} topic={topic} signedIn={signedIn} />
      ) : (
        <FrontPage region={region} signedIn={signedIn} />
      )}
      <footer className={s.footer}>
        <Link href="/">owntube.</Link>
        <a href="#main">Back to top ↑</a>
      </footer>
    </div>
  );
}
