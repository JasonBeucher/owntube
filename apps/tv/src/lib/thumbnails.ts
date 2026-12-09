import type { UnifiedVideo } from "@/lib/api";

// Same CDN fallback as apps/web `video-thumbnail-url.ts`: locally stored rows
// (history, playlists, likes, shares) keep only the video id.
function cdnUrl(videoId: string, file: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/${file}`;
}

export function videoThumbnail(video: {
  videoId: string;
  thumbnailUrl?: string;
}): string {
  return video.thumbnailUrl || fallbackThumbnail(video.videoId);
}

/** Used when an upstream (often proxied) thumbnail fails to load. */
export function fallbackThumbnail(videoId: string): string {
  return cdnUrl(videoId, "hqdefault.jpg");
}

/** Builds a card-ready video from a locally stored row. */
export function storedVideo(row: {
  videoId: string;
  channelId?: string | null;
  videoTitle?: string | null;
  channelName?: string | null;
  durationSeconds?: number | null;
}): UnifiedVideo {
  return {
    videoId: row.videoId,
    title: row.videoTitle || "Untitled video",
    channelId: row.channelId ?? undefined,
    channelName: row.channelName ?? undefined,
    durationSeconds: row.durationSeconds || undefined,
  };
}
