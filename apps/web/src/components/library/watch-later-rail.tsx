"use client";

import { formatSavedAt } from "@/components/library/library-format";
import { LibraryItemMenu } from "@/components/library/library-item-menu";
import {
  LibraryEmpty,
  LibraryError,
} from "@/components/library/library-states";
import { watchHref } from "@/components/library/library-video-row";
import {
  formatSavedCount,
  toQueueItem,
  type useWatchLater,
  type WatchLaterItem,
} from "@/components/library/use-library-data";
import { usePlayAll } from "@/components/library/use-play-all";
import { Button } from "@/components/ui/button";
import { IconClock, IconPlay } from "@/components/ui/icons";
import { Rail, RailItem } from "@/components/ui/rail";
import { VideoCard, VideoCardSkeleton } from "@/components/ui/video-card";

/** Cards in the row; the rest are one "See all" away. */
const RAIL_LIMIT = 16;
const CARD_WIDTH = "w-[clamp(220px,21vw,320px)]";
const SKELETON_KEYS = ["a", "b", "c", "d", "e"] as const;

function RailTitle({ count }: { count?: string }) {
  return (
    <>
      Watch later
      {count ? (
        <span className="ml-2 font-semibold text-muted">{count}</span>
      ) : null}
    </>
  );
}

export function WatchLaterRail({
  watchLater,
}: {
  watchLater: ReturnType<typeof useWatchLater>;
}) {
  const { query, remove } = watchLater;
  const playAll = usePlayAll();

  if (query.isPending) {
    return (
      <div aria-busy="true">
        <Rail title={<RailTitle />}>
          {SKELETON_KEYS.map((key) => (
            <RailItem key={key} className={CARD_WIDTH}>
              <VideoCardSkeleton />
            </RailItem>
          ))}
        </Rail>
      </div>
    );
  }

  if (query.isError) {
    return (
      <section className="gutter flex flex-col gap-3.5">
        <h2 className="font-display text-h2 font-bold">Watch later</h2>
        <LibraryError
          message="Watch later couldn't load."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      </section>
    );
  }

  const items = query.data;
  if (items.length === 0) {
    return (
      <section className="gutter flex flex-col gap-3.5">
        <h2 className="font-display text-h2 font-bold">Watch later</h2>
        <LibraryEmpty icon={<IconClock />} title="Nothing saved for later">
          Open the ⋯ menu on any video and pick Save to Watch later.
        </LibraryEmpty>
      </section>
    );
  }

  return (
    <Rail
      title={<RailTitle count={formatSavedCount(items)} />}
      seeAllHref={
        items.length > RAIL_LIMIT ? "/library/watch-later" : undefined
      }
      actions={
        <Button
          size="sm"
          variant="primary"
          onClick={() => playAll(items.map(toQueueItem))}
        >
          <IconPlay size={16} />
          Play all
        </Button>
      }
    >
      {items.slice(0, RAIL_LIMIT).map((item: WatchLaterItem) => (
        <RailItem key={item.videoId} className={CARD_WIDTH}>
          <VideoCard
            href={watchHref(item.videoId)}
            video={{
              videoId: item.videoId,
              title: item.videoTitle ?? item.videoId,
            }}
            meta={[item.channelName, formatSavedAt(item.createdAt)]
              .filter(Boolean)
              .join(" · ")}
            actions={
              <LibraryItemMenu
                appearance="card"
                offerWatchLater={false}
                video={{
                  videoId: item.videoId,
                  title: item.videoTitle ?? undefined,
                  channelId: item.channelId ?? undefined,
                  channelName: item.channelName ?? undefined,
                }}
                removeLabel="Remove from Watch later"
                onRemove={() => void remove(item)}
              />
            }
          />
        </RailItem>
      ))}
    </Rail>
  );
}
