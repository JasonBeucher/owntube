import { useCallback } from "react";
import { StyleSheet, Text } from "react-native";
import { api, errorMessage, type UnifiedVideo } from "@/lib/api";
import { invalidate, useQuery } from "@/lib/query";
import { playVideo, useNavigation, useOverlay } from "@/navigation";
import { colors, font } from "@/theme";
import {
  type MenuItem,
  MenuRow,
  MenuSheet,
  Sheet,
  TextEntrySheet,
} from "@/ui/Sheet";
import { Loading } from "@/ui/states";
import { toast } from "@/ui/toast";

function denormalized(video: UnifiedVideo) {
  return {
    videoId: video.videoId,
    channelId: video.channelId,
    videoTitle: video.title || undefined,
    channelName: video.channelName || undefined,
  };
}

async function setWatchLater(
  video: UnifiedVideo,
  active: boolean,
): Promise<void> {
  await api.interactions.set.mutate({
    ...denormalized(video),
    type: "save",
    active,
  });
  invalidate("library");
  toast(active ? "Saved to Watch later" : "Removed from Watch later");
}

/** The Watch later row, worded the same in card menus and the player. */
export function watchLaterItem(saved: boolean, onSelect: () => void): MenuItem {
  return {
    id: "watch-later",
    label: saved ? "Remove from Watch later" : "Save to Watch later",
    icon: saved ? "clock-remove-outline" : "clock-plus-outline",
    onSelect,
  };
}

/**
 * The long-press menu every video card shares. `extra` adds context actions
 * (remove from history, from a playlist…) at the end.
 */
export function useVideoMenu() {
  const overlay = useOverlay();
  return useCallback(
    (video: UnifiedVideo, extra: MenuItem[] = []) =>
      overlay.show(<VideoMenuSheet video={video} extra={extra} />),
    [overlay],
  );
}

function VideoMenuSheet({
  video,
  extra,
}: {
  video: UnifiedVideo;
  extra: MenuItem[];
}) {
  const navigation = useNavigation();
  const overlay = useOverlay();
  // Shown at once: the Watch later row offers to save until the state
  // arrives, and saving a video that is already saved changes nothing.
  const state = useQuery(
    () => api.interactions.state.query({ videoId: video.videoId }),
    [video.videoId],
  );
  const saved = state.data?.save ?? false;
  const items: MenuItem[] = [
    {
      label: "Play",
      icon: "play",
      onSelect: () => playVideo(navigation, [video]),
    },
    ...(video.channelId
      ? [
          {
            label: "Go to channel",
            icon: "account-box-outline",
            onSelect: () =>
              navigation.push({
                name: "channel",
                channelId: video.channelId as string,
                channelName: video.channelName,
              }),
          } satisfies MenuItem,
        ]
      : []),
    watchLaterItem(saved, () =>
      setWatchLater(video, !saved).catch((error: unknown) =>
        toast(errorMessage(error)),
      ),
    ),
    {
      label: "Add to playlist",
      icon: "playlist-plus",
      onSelect: () => overlay.show(<PlaylistPicker video={video} />),
    },
    {
      label: "Share with a friend",
      icon: "share-variant-outline",
      onSelect: () => overlay.show(<FriendPicker video={video} />),
    },
    ...(video.channelId
      ? [
          {
            label: "Don't recommend this channel",
            icon: "eye-off-outline",
            onSelect: () =>
              api.interactions.blockRecommendationChannel
                .mutate({ channelId: video.channelId as string })
                .then(() =>
                  toast("You won't see this channel in recommendations"),
                )
                .catch((error: unknown) => toast(errorMessage(error))),
          } satisfies MenuItem,
        ]
      : []),
    ...extra,
  ];
  return (
    <MenuSheet title={video.title} subtitle={video.channelName} items={items} />
  );
}

export function PlaylistPicker({ video }: { video: UnifiedVideo }) {
  const overlay = useOverlay();
  const playlists = useQuery(
    () => api.playlists.list.query(),
    [],
    ["playlists"],
  );

  const addItem = (playlistId: number, name: string) =>
    api.playlists.addItem
      .mutate({ playlistId, ...denormalized(video) })
      .then(() => {
        invalidate("playlists", "library");
        toast(`Added to ${name}`);
      })
      .catch((error: unknown) => toast(errorMessage(error)));

  const addTo = (playlistId: number, name: string) => {
    overlay.close();
    addItem(playlistId, name);
  };

  // The entry sheet is already closed when the request ends; closing again
  // would close whatever menu is open by then.
  const createPlaylist = () =>
    overlay.show(
      <TextEntrySheet
        title="New playlist"
        placeholder="Playlist name"
        submitLabel="Create"
        onSubmit={(name) =>
          api.playlists.create
            .mutate({ name })
            .then((created) => addItem(created.id, name))
            .catch((error: unknown) => toast(errorMessage(error)))
        }
      />,
    );

  return (
    <Sheet title="Add to playlist" subtitle={video.title}>
      <MenuRow
        item={{ label: "New playlist", icon: "plus", onSelect: createPlaylist }}
        hasTVPreferredFocus
        onPress={createPlaylist}
      />
      {playlists.loading ? <Loading /> : null}
      {playlists.data?.map((playlist) => (
        <MenuRow
          key={playlist.id}
          item={{
            label: playlist.name,
            icon: "playlist-play",
            detail: `${playlist.itemCount}`,
            onSelect: () => addTo(playlist.id, playlist.name),
          }}
          onPress={() => addTo(playlist.id, playlist.name)}
        />
      ))}
    </Sheet>
  );
}

export function FriendPicker({ video }: { video: UnifiedVideo }) {
  const overlay = useOverlay();
  const overview = useQuery(() => api.friends.overview.query(), []);
  const friends = overview.data?.friends ?? [];

  const send = (userId: number, label: string) => {
    overlay.close();
    api.friends.send
      .mutate({ recipientIds: [userId], ...denormalized(video) })
      .then(() => toast(`Shared with ${label}`))
      .catch((error: unknown) => toast(errorMessage(error)));
  };

  return (
    <Sheet title="Share with a friend" subtitle={video.title}>
      {overview.loading ? <Loading /> : null}
      {overview.error ? (
        <Text style={styles.note}>{overview.error}</Text>
      ) : null}
      {!overview.loading && friends.length === 0 ? (
        <Text style={styles.note}>
          No friends yet. Add friends from the owntube web app, then share from
          here.
        </Text>
      ) : null}
      {friends.map((friend, index) => (
        <MenuRow
          key={friend.userId}
          item={{
            label: friend.label,
            icon: "account-outline",
            onSelect: () => send(friend.userId, friend.label),
          }}
          hasTVPreferredFocus={index === 0}
          onPress={() => send(friend.userId, friend.label)}
        />
      ))}
      <MenuRow
        item={{ label: "Close", icon: "close", onSelect: overlay.close }}
        hasTVPreferredFocus={friends.length === 0}
        onPress={overlay.close}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textMuted, fontSize: font.md, paddingVertical: 8 },
});
