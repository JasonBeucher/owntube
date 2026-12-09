import { api, errorMessage, type UnifiedVideo } from "@/lib/api";
import { invalidate, useQuery } from "@/lib/query";
import { useResumeMap } from "@/lib/resume";
import { storedVideo } from "@/lib/thumbnails";
import {
  type ListSource,
  playVideo,
  useNavigation,
  useOverlay,
} from "@/navigation";
import type { IconName } from "@/ui/Button";
import { TileCard } from "@/ui/cards";
import { TextEntrySheet } from "@/ui/Sheet";
import { type Shelf, ShelfList } from "@/ui/shelves";
import { Loading } from "@/ui/states";
import { toast } from "@/ui/toast";
import { useVideoMenu } from "@/ui/video-menu";
import { videoShelf } from "@/ui/video-shelf";

const PREVIEW_SIZE = 12;

type Entry = {
  source: ListSource;
  title: string;
  icon: IconName;
  badge?: number;
};

/**
 * Library hub: entry tiles, then a preview shelf per list. Every list opens as
 * a full page with Play all / Shuffle.
 */
export function LibraryScreen() {
  const navigation = useNavigation();
  const overlay = useOverlay();
  const openMenu = useVideoMenu();

  const history = useQuery(
    () => api.history.list.query({ page: 1, pageSize: 30 }),
    [],
    ["history"],
  );
  const saved = useQuery(
    () => api.interactions.list.query({ type: "save", limit: PREVIEW_SIZE }),
    [],
    ["library"],
  );
  const liked = useQuery(
    () => api.interactions.list.query({ type: "like", limit: PREVIEW_SIZE }),
    [],
    ["library"],
  );
  const playlists = useQuery(
    () => api.playlists.list.query(),
    [],
    ["playlists"],
  );
  const unseen = useQuery(
    () => api.friends.unseenCount.query(),
    [],
    ["shares"],
  );

  const historyVideos = dedupeById(
    (history.data ?? []).map((row) =>
      storedVideo({ ...row, durationSeconds: row.videoDurationSeconds }),
    ),
  ).slice(0, PREVIEW_SIZE);
  const savedVideos = (saved.data ?? []).map(storedVideo);
  const likedVideos = (liked.data ?? []).map(storedVideo);
  const resume = useResumeMap(historyVideos);

  if (history.loading && saved.loading) return <Loading />;

  const open = (source: ListSource, title: string) =>
    navigation.push({ name: "list", source, title });

  const entries: Entry[] = [
    { source: { kind: "history" }, title: "History", icon: "history" },
    { source: { kind: "saved" }, title: "Watch later", icon: "clock-outline" },
    {
      source: { kind: "liked" },
      title: "Liked videos",
      icon: "thumb-up-outline",
    },
    {
      source: { kind: "shared" },
      title: "Shared with you",
      icon: "account-multiple-outline",
      badge: unseen.data?.count,
    },
  ];

  const createPlaylist = () =>
    overlay.show(
      <TextEntrySheet
        title="New playlist"
        placeholder="Playlist name"
        submitLabel="Create"
        onSubmit={(name) =>
          api.playlists.create
            .mutate({ name })
            .then(() => {
              invalidate("playlists");
              toast(`Created ${name}`);
            })
            .catch((error: unknown) => toast(errorMessage(error)))
        }
      />,
    );

  const playlistRows = playlists.data ?? [];
  const menu = (video: UnifiedVideo) => openMenu(video);
  const shelves: Shelf[] = [
    {
      key: "entries",
      title: "Library",
      kind: "videos",
      count: entries.length,
      itemKey: (index) => entries[index]?.title ?? String(index),
      renderItem: (index, props) => {
        const entry = entries[index] as Entry;
        return (
          <TileCard
            icon={entry.icon}
            label={entry.title}
            badge={entry.badge}
            {...props}
            onPress={() => open(entry.source, entry.title)}
          />
        );
      },
    },
  ];
  if (historyVideos.length > 0) {
    shelves.push(
      videoShelf({
        key: "history",
        title: "Recently watched",
        videos: historyVideos,
        resume,
        onPlay: (index) => playVideo(navigation, historyVideos, index),
        onMenu: menu,
      }),
    );
  }
  if (savedVideos.length > 0) {
    shelves.push(
      videoShelf({
        key: "saved",
        title: "Watch later",
        videos: savedVideos,
        onPlay: (index) =>
          playVideo(navigation, savedVideos, index, "Watch later"),
        onMenu: menu,
      }),
    );
  }
  if (likedVideos.length > 0) {
    shelves.push(
      videoShelf({
        key: "liked",
        title: "Liked videos",
        videos: likedVideos,
        onPlay: (index) =>
          playVideo(navigation, likedVideos, index, "Liked videos"),
        onMenu: menu,
      }),
    );
  }
  shelves.push({
    key: "playlists",
    title: "Playlists",
    kind: "videos",
    count: playlistRows.length + 1,
    itemKey: (index) => String(playlistRows[index]?.id ?? "new"),
    renderItem: (index, props) => {
      const playlist = playlistRows[index];
      if (!playlist) {
        return (
          <TileCard
            icon="playlist-plus"
            label="New playlist"
            {...props}
            onPress={createPlaylist}
          />
        );
      }
      return (
        <TileCard
          icon="playlist-play"
          label={playlist.name}
          detail={`${playlist.itemCount} video${playlist.itemCount === 1 ? "" : "s"}`}
          {...props}
          onPress={() =>
            open({ kind: "playlist", playlistId: playlist.id }, playlist.name)
          }
        />
      );
    },
  });

  return <ShelfList shelves={shelves} />;
}

function dedupeById(videos: UnifiedVideo[]): UnifiedVideo[] {
  const seen = new Set<string>();
  return videos.filter((video) => {
    if (seen.has(video.videoId)) return false;
    seen.add(video.videoId);
    return true;
  });
}
