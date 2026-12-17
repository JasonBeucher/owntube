import type { UnifiedVideo } from "@/server/services/proxy.types";

/** One entry of a channel's YouTube RSS feed (its 15 latest uploads). */
export type ChannelRssEntry = {
  video: UnifiedVideo;
  /** The feed links Shorts to `/shorts/<id>` instead of `/watch?v=<id>`. */
  isShort: boolean;
  viewCount?: number;
};

const RSS_TIMEOUT_MS = 8_000;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parseChannelRss(
  xml: string,
  channelId: string,
): ChannelRssEntry[] {
  const out: ChannelRssEntry[] = [];
  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)) {
    const entry = match[1];
    if (!entry) continue;
    const videoIdRaw = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1];
    const titleRaw = entry.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
    if (!videoIdRaw || !titleRaw) continue;
    const publishedRaw = entry.match(/<published>([^<]+)<\/published>/i)?.[1];
    const channelNameRaw = entry.match(/<name>([\s\S]*?)<\/name>/i)?.[1];
    const link = entry.match(/<link rel="alternate" href="([^"]+)"/i)?.[1];
    const viewsRaw = entry.match(/<media:statistics views="(\d+)"/i)?.[1];
    const videoId = decodeXmlEntities(videoIdRaw.trim());
    const publishedAtMs = publishedRaw ? Date.parse(publishedRaw.trim()) : NaN;
    const publishedAt = Number.isNaN(publishedAtMs)
      ? undefined
      : Math.floor(publishedAtMs / 1000);
    const viewCount = viewsRaw ? Number.parseInt(viewsRaw, 10) : undefined;
    out.push({
      video: {
        videoId,
        title: decodeXmlEntities(titleRaw.trim()),
        channelId,
        channelName: channelNameRaw
          ? decodeXmlEntities(channelNameRaw.trim())
          : undefined,
        thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
        publishedAt,
        publishedText: publishedRaw?.trim(),
      },
      isShort: link?.includes("/shorts/") ?? false,
      viewCount:
        viewCount !== undefined && Number.isFinite(viewCount)
          ? viewCount
          : undefined,
    });
  }
  return out;
}

async function fetchYoutubeFeed(
  parameter: "channel_id" | "playlist_id",
  value: string,
  timeoutMs: number,
): Promise<{ status: number; xml: string } | null> {
  try {
    const url = new URL("https://www.youtube.com/feeds/videos.xml");
    url.searchParams.set(parameter, value);
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    return {
      status: response.status,
      xml: response.ok ? await response.text() : "",
    };
  } catch {
    return null;
  }
}

/** Latest uploads of a channel from its YouTube RSS feed; empty on any failure. */
export async function fetchChannelRss(
  channelId: string,
): Promise<ChannelRssEntry[]> {
  const feed = await fetchYoutubeFeed("channel_id", channelId, RSS_TIMEOUT_MS);
  return feed ? parseChannelRss(feed.xml, channelId) : [];
}

/**
 * The playlist YouTube keeps of a channel's Shorts: the channel id with its
 * `UC` prefix replaced by `UUSH`. Null when the id is not a channel id.
 */
export function channelShortsPlaylistId(channelId: string): string | null {
  const id = channelId.trim();
  return /^UC[\w-]{22}$/.test(id) ? `UUSH${id.slice(2)}` : null;
}

/**
 * The 15 latest Shorts of a channel, from the RSS feed of its Shorts playlist.
 * Empty when the channel has none (YouTube answers 404); null when the request
 * failed, so a caller can tell an outage from a channel without Shorts.
 */
export async function fetchChannelShortsRss(
  channelId: string,
  timeoutMs: number = RSS_TIMEOUT_MS,
): Promise<ChannelRssEntry[] | null> {
  const playlistId = channelShortsPlaylistId(channelId);
  if (!playlistId) return [];
  const feed = await fetchYoutubeFeed("playlist_id", playlistId, timeoutMs);
  if (!feed) return null;
  if (feed.status === 404) return [];
  if (feed.status < 200 || feed.status >= 300) return null;
  return parseChannelRss(feed.xml, channelId);
}
