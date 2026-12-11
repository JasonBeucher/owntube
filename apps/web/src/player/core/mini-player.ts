import type { PlaybackPurpose } from "@/server/playback/plan.types";

/** The video id in `/watch/<id>`, or null on any other route. */
export function videoIdFromWatchPath(pathname: string): string | null {
  const match = /^\/watch\/([^/?#]+)/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * The mini player shows the main player's video everywhere except on that
 * video's own watch page, where the full player has it, and on the Shorts
 * page, whose own players take the sound and the whole screen.
 */
export function showsMiniPlayer({
  loaded,
  pathname,
}: {
  loaded: { videoId: string; purpose: PlaybackPurpose } | null;
  pathname: string;
}): boolean {
  if (!loaded || loaded.purpose !== "watch") return false;
  if (pathname === "/shorts") return false;
  return videoIdFromWatchPath(pathname) !== loaded.videoId;
}
