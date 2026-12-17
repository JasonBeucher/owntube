import type { InfiniteData } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";

export type HomeFeedPage = inferRouterOutputs<AppRouter>["feed"]["home"];
export type HomeFeedVideo = HomeFeedPage["videos"][number];
export type SubscriptionFeedPage =
  inferRouterOutputs<AppRouter>["subscriptions"]["mergedFeedInfinite"];
export type ThemeRowsData = inferRouterOutputs<AppRouter>["themes"]["rows"];
export type ThemeFeedData =
  inferRouterOutputs<AppRouter>["themes"]["themeFeed"];
export type ResumePositionsData =
  inferRouterOutputs<AppRouter>["history"]["resumePositions"];

/**
 * The cached home feed without the videos that match `drop`, for hiding a card
 * the moment the viewer dismisses it. The server already leaves those videos
 * out, so the next fetch agrees with the patched cache.
 */
export function withoutFeedVideos(
  data: InfiniteData<HomeFeedPage> | undefined,
  drop: (video: HomeFeedVideo) => boolean,
): InfiniteData<HomeFeedPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      videos: page.videos.filter((video) => !drop(video)),
    })),
  };
}

export function withoutFeedVideo(
  data: InfiniteData<HomeFeedPage> | undefined,
  videoId: string,
): InfiniteData<HomeFeedPage> | undefined {
  return withoutFeedVideos(data, (video) => video.videoId === videoId);
}

export function withoutFeedChannel(
  data: InfiniteData<HomeFeedPage> | undefined,
  channelId: string,
): InfiniteData<HomeFeedPage> | undefined {
  return withoutFeedVideos(data, (video) => video.channelId === channelId);
}

export function withoutThemeRowsVideo(
  data: ThemeRowsData | undefined,
  videoId: string,
): ThemeRowsData | undefined {
  if (!data) return data;
  return {
    ...data,
    rows: data.rows.map((row) => ({
      ...row,
      videos: row.videos.filter((video) => video.videoId !== videoId),
    })),
  };
}

export function withoutThemeFeedVideo(
  data: ThemeFeedData | undefined,
  videoId: string,
): ThemeFeedData | undefined {
  if (!data) return data;
  return {
    ...data,
    videos: data.videos.filter((video) => video.videoId !== videoId),
  };
}

export function withSubscriptionVideoWatched(
  data: InfiniteData<SubscriptionFeedPage> | undefined,
  videoId: string,
): InfiniteData<SubscriptionFeedPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      videos: page.videos.map((video) =>
        video.videoId === videoId ? { ...video, watched: true } : video,
      ),
    })),
  };
}

export function withResumeVideoCompleted(
  data: ResumePositionsData | undefined,
  videoId: string,
  durationSeconds = 0,
): ResumePositionsData | undefined {
  if (!data) return data;
  return data.map((entry) => {
    if (entry.videoId !== videoId) return entry;
    const videoDurationSeconds = Math.max(
      entry.videoDurationSeconds,
      durationSeconds,
    );
    return {
      ...entry,
      completed: true,
      videoDurationSeconds,
      positionSeconds:
        videoDurationSeconds > 0 ? videoDurationSeconds : entry.positionSeconds,
    };
  });
}
