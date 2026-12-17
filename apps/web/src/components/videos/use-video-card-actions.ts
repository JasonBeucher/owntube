"use client";

import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { toast } from "@/components/ui/toast";
import {
  type HomeFeedPage,
  type ResumePositionsData,
  type SubscriptionFeedPage,
  type ThemeFeedData,
  type ThemeRowsData,
  withoutFeedChannel,
  withoutFeedVideo,
  withoutThemeFeedVideo,
  withoutThemeRowsVideo,
  withResumeVideoCompleted,
  withSubscriptionVideoWatched,
} from "@/components/videos/home-feed-cache";
import { trpc } from "@/trpc/react";

const MAX_VIDEO_DURATION_SECONDS = 60 * 60 * 24;

export type ActionVideo = {
  videoId: string;
  title?: string;
  channelId?: string;
  channelName?: string;
  durationSeconds?: number;
};

function sanitizeDurationSeconds(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.min(Math.round(value), MAX_VIDEO_DURATION_SECONDS);
}

type InteractionState = { like: boolean; dislike: boolean; save: boolean };

const NO_INTERACTION: InteractionState = {
  like: false,
  dislike: false,
  save: false,
};

function isUnauthorized(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "data" in error &&
    typeof error.data === "object" &&
    error.data !== null &&
    "code" in error.data &&
    error.data.code === "UNAUTHORIZED"
  );
}

/**
 * Watch later, like, playlists, "less like this" and channel blocking for one
 * video. Dismissals patch every cached home-feed page at once rather than
 * refetching it, which would bring a hidden card back before the server's
 * pool has caught up.
 */
export function useVideoCardActions(
  video: ActionVideo,
  { loadState }: { loadState: boolean },
) {
  const { videoId } = video;
  const router = useRouter();
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();

  const state = trpc.interactions.state.useQuery(
    { videoId },
    { enabled: loadState, retry: false },
  );
  const current = state.data ?? NO_INTERACTION;

  const setInteraction = trpc.interactions.set.useMutation({
    onSuccess: () =>
      Promise.all([
        utils.interactions.state.invalidate({ videoId }),
        utils.video.related.invalidate(),
        utils.shorts.feed.invalidate(),
      ]),
  });
  const blockChannel = trpc.interactions.blockRecommendationChannel.useMutation(
    {
      onSuccess: () =>
        Promise.all([
          utils.settings.get.invalidate(),
          utils.video.related.invalidate(),
          utils.shorts.feed.invalidate(),
        ]),
    },
  );
  const addItem = trpc.playlists.addItem.useMutation({
    onSuccess: () => utils.playlists.list.invalidate(),
  });
  const createPlaylist = trpc.playlists.create.useMutation({
    onSuccess: () => utils.playlists.list.invalidate(),
  });
  const markWatchedMutation = trpc.history.markWatched.useMutation({
    onSuccess: () =>
      Promise.all([
        utils.history.list.invalidate(),
        utils.history.resumePositions.invalidate(),
        utils.history.watchedVideoIds.invalidate(),
        utils.video.related.invalidate(),
        utils.shorts.feed.invalidate(),
      ]),
  });

  const pending =
    setInteraction.isPending ||
    blockChannel.isPending ||
    addItem.isPending ||
    createPlaylist.isPending ||
    markWatchedMutation.isPending;

  const patchHomeFeed = useCallback(
    (
      patch: (
        data: InfiniteData<HomeFeedPage> | undefined,
      ) => InfiniteData<HomeFeedPage> | undefined,
    ) => {
      queryClient.setQueriesData<InfiniteData<HomeFeedPage>>(
        { queryKey: getQueryKey(trpc.feed.home, undefined, "infinite") },
        patch,
      );
    },
    [queryClient],
  );

  // The Discover row holds recommended cards too; drop them there as well.
  const patchDiscovery = useCallback(
    (drop: (candidate: { videoId: string; channelId?: string }) => boolean) => {
      utils.themes.discovery.setQueriesData({}, {}, (data) =>
        data
          ? { ...data, videos: data.videos.filter((item) => !drop(item)) }
          : data,
      );
    },
    [utils],
  );

  const setStateCache = (patch: Partial<InteractionState>) => {
    utils.interactions.state.setData({ videoId }, (previous) => ({
      ...(previous ?? NO_INTERACTION),
      ...patch,
    }));
  };

  const setOne = (type: keyof InteractionState, active: boolean) =>
    setInteraction.mutateAsync({
      videoId,
      channelId: video.channelId || undefined,
      videoTitle: video.title?.trim() || undefined,
      channelName: video.channelName?.trim() || undefined,
      type,
      active,
    });

  /** Runs an action; on failure undoes the optimistic part and says so. */
  const run = async (action: () => Promise<void>, rollback?: () => void) => {
    try {
      await action();
    } catch (error) {
      rollback?.();
      if (isUnauthorized(error)) {
        router.push(
          `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`,
        );
        return;
      }
      toast("Something went wrong. Try again.");
    }
  };

  const toggleWatchLater = () => {
    const next = !current.save;
    setStateCache({ save: next });
    return run(
      async () => {
        await setOne("save", next);
        toast(next ? "Saved to Watch later" : "Removed from Watch later");
      },
      () => setStateCache({ save: !next }),
    );
  };

  const toggleLike = () => {
    const next = !current.like;
    const wasDisliked = current.dislike;
    setStateCache(next ? { like: true, dislike: false } : { like: false });
    return run(
      async () => {
        await setOne("like", next);
        if (next && wasDisliked) await setOne("dislike", false);
        await utils.feed.home.invalidate();
        toast(next ? "Added to Liked videos" : "Like removed");
      },
      () => setStateCache({ like: !next, dislike: wasDisliked }),
    );
  };

  const undoLessLikeThis = () => {
    setStateCache({ dislike: false });
    return run(
      async () => {
        await setOne("dislike", false);
        // Let the feed refetch so the video can come back.
        await utils.feed.home.invalidate();
      },
      () => setStateCache({ dislike: true }),
    );
  };

  const lessLikeThis = () => {
    const wasLiked = current.like;
    setStateCache({ dislike: true, like: false });
    patchHomeFeed((data) => withoutFeedVideo(data, videoId));
    patchDiscovery((item) => item.videoId === videoId);
    return run(
      async () => {
        await setOne("dislike", true);
        if (wasLiked) await setOne("like", false);
        toast("You'll see fewer videos like this", {
          label: "Undo",
          onClick: () => void undoLessLikeThis(),
        });
      },
      () => {
        setStateCache({ dislike: false, like: wasLiked });
        void utils.feed.home.invalidate();
      },
    );
  };

  const blockRecommendationChannel = () => {
    const { channelId, channelName } = video;
    if (!channelId) return Promise.resolve();
    patchHomeFeed((data) => withoutFeedChannel(data, channelId));
    patchDiscovery((item) => item.channelId === channelId);
    return run(
      async () => {
        await blockChannel.mutateAsync({ channelId });
        toast(
          channelName
            ? `You won't be recommended ${channelName} anymore`
            : "You won't be recommended this channel anymore",
        );
      },
      () => void utils.feed.home.invalidate(),
    );
  };

  const addToPlaylistItem = async (playlistId: number) => {
    const result = await addItem.mutateAsync({
      playlistId,
      videoId,
      channelId: video.channelId || undefined,
      videoTitle: video.title?.trim() || undefined,
      channelName: video.channelName?.trim() || undefined,
    });
    if (!result.ok) throw new Error("Playlist not found");
  };

  const addToPlaylist = (playlist: { id: number; name: string }) =>
    run(async () => {
      await addToPlaylistItem(playlist.id);
      toast(`Added to ${playlist.name}`);
    });

  const createPlaylistWithVideo = (name: string) =>
    run(async () => {
      const created = await createPlaylist.mutateAsync({ name });
      await addToPlaylistItem(created.id);
      toast(`Added to ${name}`);
    });

  const markWatched = () => {
    const durationSeconds = sanitizeDurationSeconds(video.durationSeconds);
    const homeFilter = {
      queryKey: getQueryKey(trpc.feed.home, undefined, "infinite"),
    };
    const themeRowsFilter = {
      queryKey: getQueryKey(trpc.themes.rows, undefined, "query"),
    };
    const themeFeedFilter = {
      queryKey: getQueryKey(trpc.themes.themeFeed, undefined, "query"),
    };
    const subsFilter = {
      queryKey: getQueryKey(
        trpc.subscriptions.mergedFeedInfinite,
        undefined,
        "infinite",
      ),
    };
    const resumeFilter = {
      queryKey: getQueryKey(trpc.history.resumePositions, undefined, "query"),
    };

    const snapshots = [
      ...queryClient.getQueriesData(homeFilter),
      ...queryClient.getQueriesData(themeRowsFilter),
      ...queryClient.getQueriesData(themeFeedFilter),
      ...queryClient.getQueriesData(subsFilter),
      ...queryClient.getQueriesData(resumeFilter),
    ];

    patchHomeFeed((data) => withoutFeedVideo(data, videoId));
    patchDiscovery((item) => item.videoId === videoId);
    queryClient.setQueriesData<ThemeRowsData>(themeRowsFilter, (data) =>
      withoutThemeRowsVideo(data, videoId),
    );
    queryClient.setQueriesData<ThemeFeedData>(themeFeedFilter, (data) =>
      withoutThemeFeedVideo(data, videoId),
    );
    queryClient.setQueriesData<InfiniteData<SubscriptionFeedPage>>(
      subsFilter,
      (data) => withSubscriptionVideoWatched(data, videoId),
    );
    queryClient.setQueriesData<ResumePositionsData>(resumeFilter, (data) =>
      withResumeVideoCompleted(data, videoId, durationSeconds),
    );

    return run(
      async () => {
        await markWatchedMutation.mutateAsync({
          videoId,
          channelId: video.channelId?.trim() || undefined,
          videoDurationSeconds: durationSeconds,
          videoTitle: video.title?.trim() || undefined,
          channelName: video.channelName?.trim() || undefined,
        });
        toast("Marked as watched");
      },
      () => {
        for (const [key, data] of snapshots) {
          queryClient.setQueryData(key, data);
        }
        void utils.themes.discovery.invalidate();
      },
    );
  };

  return {
    saved: current.save,
    liked: current.like,
    disliked: current.dislike,
    pending,
    toggleWatchLater,
    toggleLike,
    lessLikeThis,
    undoLessLikeThis,
    blockRecommendationChannel,
    addToPlaylist,
    createPlaylistWithVideo,
    markWatched,
  };
}
