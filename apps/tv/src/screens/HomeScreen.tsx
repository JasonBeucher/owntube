import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { api, type UnifiedVideo } from "@/lib/api";
import { invalidate, usePaged, useQuery } from "@/lib/query";
import { useContinueWatching, useResumeMap } from "@/lib/resume";
import { storedVideo } from "@/lib/thumbnails";
import { playVideo, useLayer, useNavigation } from "@/navigation";
import { space } from "@/theme";
import { Button } from "@/ui/Button";
import { TileCard } from "@/ui/cards";
import { type Shelf, ShelfList } from "@/ui/shelves";
import { EmptyState, ErrorState, Loading } from "@/ui/states";
import { useVideoMenu } from "@/ui/video-menu";
import { chunkShelves, videoShelf } from "@/ui/video-shelf";

type Topic = "foryou" | "trending" | "music" | "gaming" | "movies";

const TOPICS: { topic: Topic; label: string }[] = [
  { topic: "foryou", label: "For you" },
  { topic: "trending", label: "Trending" },
  { topic: "music", label: "Music" },
  { topic: "gaming", label: "Gaming" },
  { topic: "movies", label: "Movies" },
];

const PAGE_SIZE = 24;
const SHELF_SIZE = 12;

export function HomeScreen() {
  const [topic, setTopic] = useState<Topic>("foryou");
  // After picking a topic, focus stays on the chip instead of jumping away.
  const [pickedTopic, setPickedTopic] = useState(false);
  return (
    <View style={styles.screen}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.topics}
        style={styles.topicsBar}
      >
        {TOPICS.map((item) => (
          <Button
            key={item.topic}
            label={item.label}
            active={item.topic === topic}
            onPress={() => {
              setPickedTopic(true);
              setTopic(item.topic);
            }}
          />
        ))}
      </ScrollView>
      {/* Remount per topic so each starts at its own first row. */}
      <TopicFeed key={topic} topic={topic} focusFirst={!pickedTopic} />
    </View>
  );
}

function TopicFeed({
  topic,
  focusFirst,
}: {
  topic: Topic;
  focusFirst: boolean;
}) {
  const navigation = useNavigation();
  const openMenu = useVideoMenu();
  const layer = useLayer();
  const [secondaryFeedsStarted, setSecondaryFeedsStarted] = useState(false);
  const personal = topic === "foryou";
  const topicLabel = TOPICS.find((item) => item.topic === topic)?.label ?? "";

  const feed = usePaged<UnifiedVideo, number>(
    (cursor) => {
      if (topic === "trending") {
        // Trending has no upstream pagination: one generous page in the
        // user's own region.
        return api.settings.get
          .query()
          .then((settings) =>
            api.trending.list.query({
              region: settings.trendingRegion,
              limit: 60,
            }),
          )
          .then((result) => ({ items: result.videos, next: undefined }));
      }
      const skip = cursor ?? 0;
      return api.feed.home
        .query({
          cursor: skip,
          pageSize: PAGE_SIZE,
          category: personal ? undefined : topic,
        })
        .then((result) => ({
          items: result.videos,
          next: result.hasMore ? skip + result.videos.length : undefined,
        }));
    },
    (video) => video.videoId,
    [topic],
  );

  const continueWatching = useContinueWatching();
  useEffect(() => {
    if (secondaryFeedsStarted || !layer.onTop || feed.loading || feed.error)
      return;
    const timer = setTimeout(() => setSecondaryFeedsStarted(true), 4000);
    return () => clearTimeout(timer);
  }, [secondaryFeedsStarted, layer.onTop, feed.loading, feed.error]);
  const shares = useQuery(
    async () => (personal ? api.friends.inbox.query({ limit: 20 }) : null),
    [personal],
    ["shares"],
  );
  const subscriptions = useQuery(
    async () =>
      personal
        ? api.subscriptions.mergedFeedInfinite.query({ limit: 24 })
        : null,
    [personal],
    ["subscriptions"],
    { enabled: personal && secondaryFeedsStarted },
  );
  const shorts = useQuery(
    async () =>
      personal ? api.shorts.feed.query({ limit: 16, purpose: "shelf" }) : null,
    [personal],
    [],
    { enabled: personal && secondaryFeedsStarted && !subscriptions.loading },
  );

  const sharedRows = useMemo(() => shares.data?.shares ?? [], [shares.data]);
  const sharedVideos = useMemo(
    () => sharedRows.map((share) => storedVideo(share)),
    [sharedRows],
  );
  const freshUploads = useMemo(
    () => (subscriptions.data?.videos ?? []).filter((video) => !video.watched),
    [subscriptions.data],
  );
  const shortsVideos = useMemo(() => shorts.data?.videos ?? [], [shorts.data]);
  const resume = useResumeMap(
    useMemo(() => [...freshUploads, ...feed.items], [freshUploads, feed.items]),
  );

  const shelves = useMemo(() => {
    const shelves: Shelf[] = [];
    const menu = (video: UnifiedVideo) => openMenu(video);
    if (personal && continueWatching.videos.length > 0) {
      shelves.push(
        videoShelf({
          key: "continue",
          title: "Continue watching",
          videos: continueWatching.videos,
          resume: continueWatching.resume,
          onPlay: (index) =>
            playVideo(navigation, continueWatching.videos, index),
          onMenu: menu,
        }),
      );
    }
    if (personal && sharedVideos.length > 0) {
      const unseen = sharedRows.filter((share) => !share.seen).length;
      shelves.push(
        videoShelf({
          key: "shared",
          title: "Shared with you",
          subtitle: unseen > 0 ? `${unseen} new` : undefined,
          videos: sharedVideos,
          resume,
          onPlay: (index) => {
            const share = sharedRows[index];
            if (share && !share.seen) {
              api.friends.markSeen.mutate({ shareId: share.id }).then(
                () => invalidate("shares"),
                () => undefined,
              );
            }
            playVideo(navigation, sharedVideos, index, "Shared with you");
          },
          onMenu: menu,
        }),
      );
    }
    if (personal && freshUploads.length > 0) {
      shelves.push(
        videoShelf({
          key: "subscriptions",
          title: "New from your subscriptions",
          videos: freshUploads,
          resume,
          onPlay: (index) =>
            playVideo(navigation, freshUploads, index, "Subscriptions"),
          onMenu: menu,
        }),
      );
    }
    if (personal && shortsVideos.length > 0) {
      shelves.push(
        videoShelf({
          key: "shorts",
          title: "Shorts",
          videos: shortsVideos,
          shorts: true,
          onPlay: (index) =>
            navigation.push({ name: "shorts", videos: shortsVideos, index }),
          onMenu: menu,
        }),
      );
    }
    shelves.push(
      ...chunkShelves(feed.items, SHELF_SIZE, (videos, offset) =>
        videoShelf({
          key: `feed-${offset}`,
          title: personal
            ? offset === 0
              ? "Recommended"
              : "More for you"
            : offset === 0
              ? topicLabel
              : `More ${topicLabel.toLowerCase()}`,
          videos,
          resume,
          onPlay: (index) =>
            playVideo(navigation, [videos[index] as UnifiedVideo]),
          onMenu: menu,
        }),
      ),
    );
    return shelves;
  }, [
    personal,
    topicLabel,
    continueWatching,
    sharedRows,
    sharedVideos,
    freshUploads,
    shortsVideos,
    feed.items,
    resume,
    navigation,
    openMenu,
  ]);

  // The other shelves stay when the feed fails; the feed keeps a way to retry.
  const feedError = feed.items.length === 0 ? feed.error : null;
  const { refetch: refetchFeed } = feed;
  const shownShelves = useMemo(
    (): Shelf[] =>
      feedError === null
        ? shelves
        : [
            ...shelves,
            {
              key: "feed-error",
              title: personal ? "Recommended" : topicLabel,
              subtitle: feedError,
              kind: "videos",
              count: 1,
              itemKey: () => "retry",
              renderItem: (_index, props) => (
                <TileCard
                  icon="refresh"
                  label="Try again"
                  {...props}
                  onPress={refetchFeed}
                />
              ),
            },
          ],
    [shelves, feedError, personal, topicLabel, refetchFeed],
  );

  if (feed.loading && shelves.length === 0) return <Loading />;
  if (feedError !== null && shelves.length === 0) {
    return <ErrorState message={feedError} onRetry={refetchFeed} />;
  }
  if (shelves.length === 0) {
    return (
      <EmptyState
        icon="television-play"
        title="Nothing to show yet"
        message="Search for something you like: recommendations build from what you watch."
        action={{ label: "Search", onPress: () => navigation.setTab("search") }}
      />
    );
  }
  return (
    <ShelfList
      shelves={shownShelves}
      onEndReached={feed.loadMore}
      loadingMore={feed.loadingMore}
      focusFirst={focusFirst}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: space.lg },
  // ScrollViews shrink by default; next to a tall list this one collapsed to 0.
  topicsBar: { flexGrow: 0, flexShrink: 0 },
  topics: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
});
