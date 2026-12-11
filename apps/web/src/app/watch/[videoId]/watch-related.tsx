"use client";

import { sidebarVideos } from "@/app/watch/[videoId]/watch-sidebar";
import { FeedVideoCard } from "@/components/home/home-rails";
import { nextFeedCursor } from "@/components/home/home-rows";
import { VideoCardSkeleton } from "@/components/ui/video-card";
import { trpc } from "@/trpc/react";

/** The home page's page size, so a feed it already loaded serves this too. */
const FEED_PAGE_SIZE = 24;
const SKELETON_KEYS = ["a", "b", "c", "d"] as const;

const LIST =
  "grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-3 gap-y-8 lg:grid-cols-1 lg:gap-y-6";

/**
 * Videos to watch next, beside the player on a wide screen and under the
 * details on a narrow one. When the upstream has no related videos for this
 * one, the home feed stands in: recommendations, or trending without an
 * account.
 */
export function WatchRelated({
  videoId,
  region,
  signedIn,
  hideRestricted,
  className,
}: {
  videoId: string;
  region: string;
  signedIn: boolean;
  hideRestricted: boolean;
  className?: string;
}) {
  // Same query as the end screen's, so both share one fetch.
  const related = trpc.video.related.useQuery(
    { videoId },
    { staleTime: 5 * 60_000 },
  );
  const relatedVideos = sidebarVideos(videoId, related.data?.videos ?? [], {
    hideRestricted,
  });
  const fromFeed =
    related.isError || (related.isSuccess && relatedVideos.length === 0);
  const feed = trpc.feed.home.useInfiniteQuery(
    { region, pageSize: FEED_PAGE_SIZE },
    {
      initialCursor: 0,
      getNextPageParam: nextFeedCursor,
      enabled: fromFeed,
    },
  );
  const feedPage = feed.data?.pages[0];
  const feedVideos = sidebarVideos(videoId, feedPage?.videos ?? [], {
    hideRestricted,
  });
  const personalized = feedPage?.kind === "personalized";

  const loading = related.isPending || (fromFeed && feed.isPending);
  const videos = fromFeed ? feedVideos : relatedVideos;
  const title = !fromFeed
    ? "More like this"
    : personalized
      ? "For you"
      : "Trending";

  return (
    <section aria-labelledby="watch-related-title" className={className}>
      <h2
        id="watch-related-title"
        className="mb-3.5 font-display text-h2 font-bold"
      >
        {loading ? "More like this" : title}
      </h2>
      {loading ? (
        <ul aria-busy="true" className={LIST}>
          {SKELETON_KEYS.map((key) => (
            <li key={key}>
              <VideoCardSkeleton />
            </li>
          ))}
        </ul>
      ) : videos.length > 0 ? (
        <ul className={LIST}>
          {videos.map((video) => (
            <li key={video.videoId}>
              <FeedVideoCard
                video={video}
                meta={fromFeed ? "reason" : "views"}
                signedIn={signedIn}
                recommended={fromFeed ? personalized : true}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-md text-muted">
          No suggestions for this video right now.
        </p>
      )}
    </section>
  );
}
