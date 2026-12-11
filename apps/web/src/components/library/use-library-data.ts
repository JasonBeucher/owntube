"use client";

import { useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { toast } from "@/components/ui/toast";
import type { QueueItem } from "@/player/core/watch-queue";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/react";

type RouterOutputs = inferRouterOutputs<AppRouter>;

export type WatchLaterItem = RouterOutputs["interactions"]["list"][number];
export type PlaylistSummary = RouterOutputs["playlists"]["list"][number];
export type PlaylistItem = RouterOutputs["playlists"]["items"]["items"][number];
export type HistoryItem = RouterOutputs["history"]["list"][number];

/** The most Watch later videos the API returns in one list. */
export const WATCH_LATER_LIMIT = 200;
const WATCH_LATER_INPUT = { type: "save", limit: WATCH_LATER_LIMIT } as const;

/** Watch later's size for headings; the list stops at the API's limit. */
export function formatSavedCount(items: readonly unknown[]): string {
  return items.length >= WATCH_LATER_LIMIT
    ? `${WATCH_LATER_LIMIT}+`
    : String(items.length);
}

/**
 * Lists on this screen change from other screens (a save on the watch page,
 * a video added to a playlist from Home), so they refetch on every visit and
 * show the cached copy meanwhile.
 */
const FRESH_ON_VISIT = { staleTime: 0 } as const;

/** A saved video as the queue and the menus want it. */
export function toQueueItem(item: {
  videoId: string;
  videoTitle: string | null;
  channelName: string | null;
}): QueueItem {
  return {
    videoId: item.videoId,
    title: item.videoTitle ?? item.videoId,
    channelName: item.channelName,
    durationSeconds: null,
  };
}

/** Watch later, newest first, and removing a video from it. */
export function useWatchLater() {
  const utils = trpc.useUtils();
  const query = trpc.interactions.list.useQuery(
    WATCH_LATER_INPUT,
    FRESH_ON_VISIT,
  );
  const setInteraction = trpc.interactions.set.useMutation();

  async function remove(item: WatchLaterItem) {
    const previous = utils.interactions.list.getData(WATCH_LATER_INPUT);
    utils.interactions.list.setData(WATCH_LATER_INPUT, (rows) =>
      rows?.filter((row) => row.videoId !== item.videoId),
    );
    utils.interactions.state.setData({ videoId: item.videoId }, (state) =>
      state ? { ...state, save: false } : state,
    );
    try {
      await setInteraction.mutateAsync({
        videoId: item.videoId,
        type: "save",
        active: false,
      });
      toast("Removed from Watch later");
    } catch {
      utils.interactions.list.setData(WATCH_LATER_INPUT, previous);
      toast("Couldn't remove the video. Try again.");
    } finally {
      void utils.interactions.list.invalidate({ type: "save" });
      void utils.interactions.state.invalidate({ videoId: item.videoId });
    }
  }

  return { query, remove };
}

export function usePlaylists() {
  return trpc.playlists.list.useQuery(undefined, FRESH_ON_VISIT);
}

/** A playlist's videos, oldest first, and removing one of them. */
export function usePlaylistItems(playlistId: number, playlistName: string) {
  const utils = trpc.useUtils();
  const query = trpc.playlists.items.useQuery({ playlistId }, FRESH_ON_VISIT);
  const removeItem = trpc.playlists.removeItem.useMutation();

  async function remove(item: PlaylistItem) {
    const previousItems = utils.playlists.items.getData({ playlistId });
    const previousList = utils.playlists.list.getData();
    utils.playlists.items.setData({ playlistId }, (data) =>
      data
        ? {
            items: data.items.filter((row) => row.videoId !== item.videoId),
          }
        : data,
    );
    utils.playlists.list.setData(undefined, (lists) =>
      lists?.map((list) =>
        list.id === playlistId
          ? { ...list, itemCount: Math.max(0, list.itemCount - 1) }
          : list,
      ),
    );
    try {
      const result = await removeItem.mutateAsync({
        playlistId,
        videoId: item.videoId,
      });
      if (!result.ok) throw new Error("Playlist not found");
      toast(`Removed from ${playlistName}`);
    } catch {
      utils.playlists.items.setData({ playlistId }, previousItems);
      utils.playlists.list.setData(undefined, previousList);
      toast("Couldn't remove the video. Try again.");
    } finally {
      void utils.playlists.items.invalidate({ playlistId });
      void utils.playlists.list.invalidate();
    }
  }

  return { query, remove };
}

/**
 * Removes a history entry from every cached history page at once (this
 * screen's pages, Home's "Continue watching"), then lets them refetch so
 * the pages after it close the gap.
 */
export function useRemoveHistoryEntry() {
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  const softDelete = trpc.history.softDelete.useMutation();

  return async function remove(item: HistoryItem) {
    const filters = {
      queryKey: getQueryKey(trpc.history.list, undefined, "query"),
    };
    const snapshot = queryClient.getQueriesData<HistoryItem[]>(filters);
    queryClient.setQueriesData<HistoryItem[]>(filters, (rows) =>
      rows?.filter((row) => row.id !== item.id),
    );
    try {
      await softDelete.mutateAsync({ id: item.id });
      toast("Removed from history");
    } catch {
      for (const [key, rows] of snapshot) queryClient.setQueryData(key, rows);
      toast("Couldn't remove the video. Try again.");
    } finally {
      void utils.history.list.invalidate();
    }
  };
}
