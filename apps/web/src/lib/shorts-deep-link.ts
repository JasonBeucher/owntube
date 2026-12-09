import type { UnifiedVideo, VideoDetail } from "@/server/services/proxy.types";

/** Feed card fields of a resolved video, for a deep-linked short missing from the feed. */
export function shortCardFromVideoDetail(detail: VideoDetail): UnifiedVideo {
  return {
    videoId: detail.videoId,
    title: detail.title,
    channelId: detail.channelId,
    channelName: detail.channelName,
    channelAvatarUrl: detail.channelAvatarUrl,
    thumbnailUrl: detail.thumbnailUrl,
    durationSeconds: detail.durationSeconds,
    viewCount: detail.viewCount,
    publishedText: detail.publishedText,
    publishedAt: detail.publishedAt,
    isLive: detail.isLive,
    isUpcoming: detail.isUpcoming,
  };
}

/**
 * A `/shorts?v=` link opens on the requested short: it goes first, and any other
 * occurrence further down the feed is dropped so it is not shown twice.
 */
export function placeRequestedShortFirst(
  videos: readonly UnifiedVideo[],
  requested: UnifiedVideo,
): UnifiedVideo[] {
  return [
    requested,
    ...videos.filter((video) => video.videoId !== requested.videoId),
  ];
}
