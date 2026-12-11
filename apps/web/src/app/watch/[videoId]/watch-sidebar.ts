import { stripRestrictedListVideos } from "@/lib/feed-exclude-restricted";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Most videos the column beside the player lists. */
export const SIDEBAR_LIMIT = 20;

/**
 * The videos to list beside the player: without the one playing, without
 * repeats and, unless the viewer asked to see them, without members-only
 * videos.
 */
export function sidebarVideos<T extends UnifiedVideo>(
  currentVideoId: string,
  videos: readonly T[],
  { hideRestricted }: { hideRestricted: boolean },
): T[] {
  const candidates = hideRestricted
    ? stripRestrictedListVideos(videos)
    : videos;
  const seen = new Set([currentVideoId]);
  const picked: T[] = [];
  for (const video of candidates) {
    if (seen.has(video.videoId)) continue;
    seen.add(video.videoId);
    picked.push(video);
    if (picked.length === SIDEBAR_LIMIT) break;
  }
  return picked;
}
