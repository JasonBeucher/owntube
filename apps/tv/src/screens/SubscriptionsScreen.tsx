import { api, type UnifiedVideo } from "@/lib/api";
import { usePaged, useQuery } from "@/lib/query";
import { useResumeMap } from "@/lib/resume";
import { playVideo, useNavigation } from "@/navigation";
import { ChannelCard } from "@/ui/cards";
import { type Shelf, ShelfList } from "@/ui/shelves";
import {
  EmptyState,
  ErrorState,
  Loading,
  useRefreshErrorToast,
} from "@/ui/states";
import { useVideoMenu } from "@/ui/video-menu";
import { chunkShelves, videoShelf } from "@/ui/video-shelf";

const PAGE_SIZE = 24;
const SHELF_SIZE = 12;

type FeedVideo = UnifiedVideo & { watched: boolean };

/** Channel row on top, then every upload from followed channels, newest first. */
export function SubscriptionsScreen() {
  const navigation = useNavigation();
  const openMenu = useVideoMenu();
  const channels = useQuery(
    () => api.subscriptions.listSidebar.query({ limit: 50 }),
    [],
    ["subscriptions"],
  );
  const feed = usePaged<FeedVideo, string>(
    (cursor) =>
      api.subscriptions.mergedFeedInfinite
        .query({ limit: PAGE_SIZE, cursor })
        .then((page) => ({
          items: page.videos,
          next: page.nextCursor ?? undefined,
        })),
    (video) => video.videoId,
    [],
    ["subscriptions"],
  );
  const resume = useResumeMap(feed.items);
  useRefreshErrorToast(channels.error, channels.data !== undefined);
  useRefreshErrorToast(feed.error, feed.items.length > 0);

  if (channels.loading || (feed.loading && feed.items.length === 0)) {
    return <Loading />;
  }
  if (!channels.data) {
    return (
      <ErrorState
        message={channels.error ?? "Subscriptions unavailable."}
        onRetry={channels.refetch}
      />
    );
  }
  const channelRows = channels.data;
  if (channelRows.length === 0) {
    return (
      <EmptyState
        icon="youtube-subscription"
        title="No subscriptions yet"
        message="Subscribe to channels from a video or a channel page to follow their uploads here."
        action={{ label: "Search", onPress: () => navigation.setTab("search") }}
      />
    );
  }
  if (feed.error && feed.items.length === 0) {
    return <ErrorState message={feed.error} onRetry={feed.refetch} />;
  }

  const shelves: Shelf[] = [
    {
      key: "channels",
      title: "Channels",
      kind: "channels",
      count: channelRows.length + 1,
      itemKey: (index) => channelRows[index]?.channelId ?? "all",
      renderItem: (index, props) => {
        const channel = channelRows[index];
        if (!channel) {
          return (
            <ChannelCard
              name="All channels"
              icon="view-grid-outline"
              {...props}
              onPress={() => navigation.push({ name: "channels" })}
            />
          );
        }
        return (
          <ChannelCard
            name={channel.channelName}
            avatarUrl={channel.avatarUrl}
            {...props}
            onPress={() =>
              navigation.push({
                name: "channel",
                channelId: channel.channelId,
                channelName: channel.channelName,
              })
            }
          />
        );
      },
    },
    ...chunkShelves(feed.items, SHELF_SIZE, (videos, offset) =>
      videoShelf({
        key: `uploads-${offset}`,
        title: offset === 0 ? "Latest" : "Earlier",
        videos,
        resume,
        onPlay: (index) =>
          playVideo(navigation, videos, index, "Subscriptions"),
        onMenu: (video) => openMenu(video),
      }),
    ),
  ];

  return (
    <ShelfList
      shelves={shelves}
      onEndReached={feed.loadMore}
      loadingMore={feed.loadingMore}
    />
  );
}
