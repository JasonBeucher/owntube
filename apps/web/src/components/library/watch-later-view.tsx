"use client";

import {
  formatSavedAt,
  formatVideoCount,
} from "@/components/library/library-format";
import { LibraryItemMenu } from "@/components/library/library-item-menu";
import {
  LibraryEmpty,
  LibraryError,
} from "@/components/library/library-states";
import {
  channelPart,
  LibraryVideoRow,
  MetaLine,
  RowIndex,
} from "@/components/library/library-video-row";
import {
  SavedListLayout,
  SavedListSkeleton,
} from "@/components/library/saved-list-layout";
import {
  toQueueItem,
  useWatchLater,
  WATCH_LATER_LIMIT,
} from "@/components/library/use-library-data";
import { usePlayAll } from "@/components/library/use-play-all";
import { Button } from "@/components/ui/button";
import { IconClock, IconPlay } from "@/components/ui/icons";

/** Every video saved for later, newest first, as a list to play or trim. */
export function WatchLaterView() {
  const { query, remove } = useWatchLater();
  const playAll = usePlayAll();

  if (query.isPending) return <SavedListSkeleton />;

  const items = query.data ?? [];
  const full = items.length >= WATCH_LATER_LIMIT;

  return (
    <SavedListLayout
      title="Watch later"
      facts={
        query.data
          ? full
            ? `The ${WATCH_LATER_LIMIT} most recent saves`
            : formatVideoCount(items.length)
          : null
      }
      coverVideoId={items[0]?.videoId ?? null}
      actions={
        items.length > 0 ? (
          <Button
            variant="primary"
            onClick={() => playAll(items.map(toQueueItem))}
          >
            <IconPlay size={18} />
            Play all
          </Button>
        ) : null
      }
    >
      {query.isError && !query.data ? (
        <LibraryError
          message="Watch later couldn't load."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <LibraryEmpty icon={<IconClock />} title="Nothing saved for later">
          Open the ⋯ menu on any video and pick Save to Watch later.
        </LibraryEmpty>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {items.map((item, index) => (
            <LibraryVideoRow
              key={item.videoId}
              videoId={item.videoId}
              title={item.videoTitle}
              leading={<RowIndex value={index + 1} />}
              meta={
                <MetaLine
                  parts={[
                    channelPart(item.channelId, item.channelName),
                    formatSavedAt(item.createdAt),
                  ]}
                />
              }
              actions={
                <LibraryItemMenu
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
          ))}
        </ol>
      )}
    </SavedListLayout>
  );
}
