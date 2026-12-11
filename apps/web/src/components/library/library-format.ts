import { formatPublishedLabel } from "@/lib/video-display";

export function playlistHref(playlistId: number): string {
  return `/library/playlists/${playlistId}`;
}

/** "1 video", "1,234 videos", with a non-breaking space. */
export function formatVideoCount(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "video" : "videos"}`;
}

/** "Saved 3 days ago", from a unix time in seconds. */
export function formatSavedAt(createdAt: number): string | null {
  const when = formatPublishedLabel(undefined, createdAt);
  return when ? `Saved ${when}` : null;
}

/** "Updated 2 hours ago", from a unix time in seconds. */
export function formatUpdatedAt(updatedAt: number): string | null {
  const when = formatPublishedLabel(undefined, updatedAt);
  return when ? `Updated ${when}` : null;
}

/**
 * The channel id worth linking to: Takeout imports store "unknown" when the
 * export had no channel.
 */
export function linkableChannelId(channelId: string | null): string | null {
  return channelId && channelId !== "unknown" ? channelId : null;
}
