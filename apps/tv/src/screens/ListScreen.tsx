import { useEffect, useRef } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { api, errorMessage, type UnifiedVideo } from "@/lib/api";
import { formatAgo } from "@/lib/format";
import { invalidate, type Tag, usePaged } from "@/lib/query";
import { resumeFraction, useResumeMap } from "@/lib/resume";
import { storedVideo } from "@/lib/thumbnails";
import {
  type ListSource,
  playVideo,
  useLayer,
  useNavigation,
  useOverlay,
} from "@/navigation";
import { colors, font, layout, space } from "@/theme";
import { Button } from "@/ui/Button";
import { VideoCard } from "@/ui/cards";
import { ConfirmSheet, type MenuItem } from "@/ui/Sheet";
import {
  EmptyState,
  ErrorState,
  Loading,
  useRefreshErrorToast,
} from "@/ui/states";
import { toast } from "@/ui/toast";
import { useVideoMenu } from "@/ui/video-menu";

const COLUMNS = 4;
const HISTORY_PAGE = 40;

type Item = { video: UnifiedVideo; historyId?: number; shareId?: number };

/** Unique per row: pages are deduped by it, so it also keys the grid cells. */
function itemKey(item: Item): string {
  if (item.historyId !== undefined) return `h${item.historyId}`;
  if (item.shareId !== undefined) return `s${item.shareId}`;
  return item.video.videoId;
}

const TAGS: Record<ListSource["kind"], Tag[]> = {
  history: ["history"],
  saved: ["library"],
  liked: ["library"],
  shared: ["shares"],
  playlist: ["playlists"],
};

function fetchItems(
  source: ListSource,
  page: number | undefined,
): Promise<{ items: Item[]; next: number | undefined }> {
  switch (source.kind) {
    case "history": {
      const current = page ?? 1;
      return api.history.list
        .query({ page: current, pageSize: HISTORY_PAGE })
        .then((rows) => ({
          items: rows.map((row) => ({
            historyId: row.id,
            video: storedVideo({
              ...row,
              durationSeconds: row.videoDurationSeconds,
            }),
          })),
          next: rows.length === HISTORY_PAGE ? current + 1 : undefined,
        }));
    }
    case "saved":
    case "liked":
      return api.interactions.list
        .query({ type: source.kind === "saved" ? "save" : "like", limit: 200 })
        .then((rows) => ({
          items: rows.map((row) => ({ video: storedVideo(row) })),
          next: undefined,
        }));
    case "shared":
      return api.friends.inbox.query({ limit: 100 }).then((result) => ({
        items: result.shares.map((share) => ({
          shareId: share.id,
          video: {
            ...storedVideo(share),
            // Shown on the card's meta line in place of a publish date.
            publishedText: [
              `From ${share.senderLabel}`,
              formatAgo(share.createdAt),
              share.note ? `“${share.note}”` : null,
            ]
              .filter(Boolean)
              .join(" • "),
          },
        })),
        next: undefined,
      }));
    case "playlist":
      return api.playlists.items
        .query({ playlistId: source.playlistId })
        .then((result) => ({
          items: result.items.map((row) => ({ video: storedVideo(row) })),
          next: undefined,
        }));
  }
}

/** One library list as a grid, with Play all / Shuffle and per-item actions. */
export function ListScreen({
  source,
  title,
}: {
  source: ListSource;
  title: string;
}) {
  const navigation = useNavigation();
  const overlay = useOverlay();
  const openMenu = useVideoMenu();
  const layer = useLayer();
  // A request finishing after the user left must not pop someone else's page.
  const onTopRef = useRef(layer.onTop);
  onTopRef.current = layer.onTop;
  useEffect(
    () => () => {
      onTopRef.current = false;
    },
    [],
  );
  const list = usePaged<Item, number>(
    (page) => fetchItems(source, page),
    itemKey,
    [source],
    TAGS[source.kind],
  );
  const videos = list.items.map((item) => item.video);
  const resume = useResumeMap(videos);
  useRefreshErrorToast(list.error, list.items.length > 0);

  const play = (index: number) => playVideo(navigation, videos, index, title);
  const shuffle = () => {
    const shuffled = [...videos];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [
        shuffled[j] as UnifiedVideo,
        shuffled[i] as UnifiedVideo,
      ];
    }
    playVideo(navigation, shuffled, 0, `${title} (shuffled)`);
  };

  const run = (task: Promise<unknown>, message: string, tags: Tag[]) =>
    task
      .then(() => {
        invalidate(...tags);
        toast(message);
      })
      .catch((error: unknown) => toast(errorMessage(error)));

  const contextItems = (item: Item): MenuItem[] => {
    const { video } = item;
    switch (source.kind) {
      case "history":
        return item.historyId
          ? [
              {
                label: "Remove from history",
                icon: "delete-outline",
                destructive: true,
                onSelect: () =>
                  run(
                    api.history.softDelete.mutate({
                      id: item.historyId as number,
                    }),
                    "Removed from history",
                    ["history"],
                  ),
              },
            ]
          : [];
      case "liked":
        return [
          {
            label: "Remove from Liked videos",
            icon: "thumb-up-outline",
            destructive: true,
            onSelect: () =>
              run(
                api.interactions.set.mutate({
                  videoId: video.videoId,
                  type: "like",
                  active: false,
                }),
                "Removed from Liked videos",
                ["library"],
              ),
          },
        ];
      case "playlist":
        return [
          {
            label: "Remove from playlist",
            icon: "playlist-remove",
            destructive: true,
            onSelect: () =>
              run(
                api.playlists.removeItem.mutate({
                  playlistId: source.playlistId,
                  videoId: video.videoId,
                }),
                `Removed from ${title}`,
                ["playlists", "library"],
              ),
          },
        ];
      case "shared":
        return item.shareId
          ? [
              {
                label: "Dismiss",
                icon: "close-circle-outline",
                destructive: true,
                onSelect: () =>
                  run(
                    api.friends.dismiss.mutate({
                      shareId: item.shareId as number,
                    }),
                    "Dismissed",
                    ["shares"],
                  ),
              },
            ]
          : [];
      case "saved":
        return [];
    }
  };

  const deletePlaylist = () => {
    if (source.kind !== "playlist") return;
    overlay.show(
      <ConfirmSheet
        title={`Delete “${title}”?`}
        message="The videos stay available; only the playlist is removed."
        confirmLabel="Delete playlist"
        destructive
        onConfirm={() =>
          api.playlists.remove
            .mutate({ playlistId: source.playlistId })
            .then(() => {
              invalidate("playlists", "library");
              toast(`Deleted ${title}`);
              if (onTopRef.current) navigation.pop();
            })
            .catch((error: unknown) => toast(errorMessage(error)))
        }
      />,
    );
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.count}>
          {list.items.length}
          {list.hasMore ? "+" : ""} video{list.items.length === 1 ? "" : "s"}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label="Play all"
          icon="play"
          variant="primary"
          disabled={videos.length === 0}
          hasTVPreferredFocus={videos.length > 0}
          onPress={() => play(0)}
        />
        <Button
          label="Shuffle"
          icon="shuffle-variant"
          disabled={videos.length < 2}
          onPress={shuffle}
        />
        {source.kind === "shared" && list.items.length > 0 ? (
          <Button
            label="Mark all seen"
            icon="check-all"
            onPress={() =>
              run(api.friends.markAllSeen.mutate(), "All caught up", ["shares"])
            }
          />
        ) : null}
        {source.kind === "playlist" ? (
          <Button
            label="Delete playlist"
            icon="delete-outline"
            onPress={deletePlaylist}
          />
        ) : null}
      </View>
    </View>
  );

  if (list.loading) {
    return <Loading action={{ label: "Back", onPress: navigation.pop }} />;
  }
  if (list.error && list.items.length === 0) {
    return <ErrorState message={list.error} onRetry={list.refetch} />;
  }

  return (
    <View style={styles.screen}>
      {header}
      {videos.length === 0 ? (
        <EmptyState
          icon="playlist-remove"
          title="Nothing here yet"
          action={{ label: "Back", onPress: navigation.pop }}
        />
      ) : (
        <FlatList
          // Android detaches off-screen rows by default, and detached views
          // can't take D-pad focus: moving onto them would only scroll.
          removeClippedSubviews={false}
          data={list.items}
          numColumns={COLUMNS}
          keyExtractor={itemKey}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.grid}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.6}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <VideoCard
              video={item.video}
              progress={resumeFraction(resume.get(item.video.videoId))}
              onPress={() => {
                if (item.shareId) {
                  api.friends.markSeen.mutate({ shareId: item.shareId }).then(
                    () => invalidate("shares"),
                    () => undefined,
                  );
                }
                play(index);
              }}
              onLongPress={() => openMenu(item.video, contextItems(item))}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: space.xl,
    paddingHorizontal: layout.screenPadding,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xl,
    marginBottom: space.lg,
  },
  headerText: { flex: 1 },
  title: { color: colors.text, fontSize: font.xxl, fontWeight: "800" },
  count: { color: colors.textMuted, fontSize: font.md },
  actions: { flexDirection: "row", gap: space.sm },
  grid: { paddingVertical: space.sm, paddingBottom: 120, gap: space.lg },
  gridRow: { gap: layout.gap, paddingHorizontal: space.sm },
});
