import type { InfiniteData } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";

export type HomeFeedPage = inferRouterOutputs<AppRouter>["feed"]["home"];
export type HomeFeedVideo = HomeFeedPage["videos"][number];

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
