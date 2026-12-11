import { formatPublishedLabel, formatViews } from "@/lib/video-display";
import { resumeFraction } from "@/player/core/resume";
import type { ResumeEntry } from "@/server/playback/plan.types";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Most videos `history.resumePositions` takes in one call. */
export const RESUME_LOOKUP_LIMIT = 200;

/**
 * A card's line under its title on a channel page: when, then how many
 * views. The channel's name would only repeat the page's.
 */
export function channelVideoMeta(
  video: Pick<UnifiedVideo, "viewCount" | "publishedText" | "publishedAt">,
): string {
  return [
    formatPublishedLabel(video.publishedText, video.publishedAt),
    formatViews(video.viewCount),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The ids of a page of videos to look up saved positions for, once each. */
export function resumeLookupIds(
  videos: readonly Pick<UnifiedVideo, "videoId">[],
): string[] {
  return [...new Set(videos.map((video) => video.videoId))].slice(
    0,
    RESUME_LOOKUP_LIMIT,
  );
}

/**
 * How far the viewer got in each video, for the cards' progress bars.
 * Videos barely started, or of unknown length, get no bar.
 */
export function resumeProgressById(
  entries: readonly (ResumeEntry & { videoId: string })[],
): Map<string, number> {
  const progress = new Map<string, number>();
  for (const { videoId, ...entry } of entries) {
    const fraction = resumeFraction(entry);
    if (fraction !== null) progress.set(videoId, fraction);
  }
  return progress;
}
