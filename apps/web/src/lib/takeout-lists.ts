import { parseCsv } from "@/lib/parse-csv";
import {
  looksLikeYoutubeChannelId,
  normalizeYoutubeChannelId,
} from "@/lib/youtube-channel-id";

export type TakeoutPlaylistVideo = {
  videoId: string;
  /** Unix seconds. */
  addedAt: number;
};

export type TakeoutPlaylist = {
  name: string;
  videos: TakeoutPlaylistVideo[];
};

const PLAYLIST_NAME_MAX = 120;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

/**
 * Takeout names each playlist file after the playlist, in the account's
 * language: "Vidéos de Musique.csv", "Musique-videos.csv".
 */
function playlistNameFromPath(path: string): string {
  const fileName = path.split("/").at(-1) ?? path;
  return fileName
    .replace(/\.csv$/i, "")
    .replace(/^vid[ée]os de /i, "")
    .replace(/-vid[ée]os$/i, "")
    .trim();
}

/**
 * A playlist file: a video per row, its id then the time it was added
 * ("ID vidéo,Code temporel de création…", "Video ID,Playlist Video Creation
 * Timestamp"). Exports from before 2023 open with a block describing the
 * playlist, its title in the fifth column. Other files of the export start
 * with a video id too (songs, uploads, their texts), but carry more columns.
 */
export function parseTakeoutPlaylistCsv(
  path: string,
  text: string,
): TakeoutPlaylist | null {
  const rows = parseCsv(text);
  const videos: TakeoutPlaylistVideo[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.length !== 2) continue;
    // Google writes ids that start with "-" after a space, so spreadsheets
    // don't take them for formulas.
    const videoId = row[0]?.trim() ?? "";
    const added = row[1]?.trim() ?? "";
    if (!VIDEO_ID.test(videoId) || !TIMESTAMP.test(added)) continue;
    const time = Date.parse(added);
    if (!Number.isFinite(time) || seen.has(videoId)) continue;
    seen.add(videoId);
    videos.push({ videoId, addedAt: Math.floor(time / 1000) });
  }
  if (videos.length === 0) return null;

  const legacyTitle = /^playlist id$/i.test(rows[0]?.[0]?.trim() ?? "")
    ? rows[1]?.[4]?.trim()
    : undefined;
  const name = legacyTitle || playlistNameFromPath(path) || "Imported playlist";
  return { name: name.slice(0, PLAYLIST_NAME_MAX), videos };
}

const WATCH_LATER_NAMES = new Set(["watch later", "à regarder plus tard"]);

/** YouTube's own Watch later list, exported as a playlist like the others. */
export function isWatchLaterPlaylist(name: string): boolean {
  return WATCH_LATER_NAMES.has(name.normalize("NFC").trim().toLowerCase());
}

const CHANNEL_URL = /youtube\.com\/channel\/([A-Za-z0-9_-]{10,64})/i;

/**
 * subscriptions.csv: a channel per row with its URL. Other files of the
 * export list a channel id too (the account's own channel), never its URL,
 * so the URL is what marks a subscription.
 */
export function parseTakeoutSubscriptionsCsv(text: string): string[] {
  const channelIds = new Set<string>();
  for (const row of parseCsv(text)) {
    for (const cell of row) {
      const fromUrl = cell.match(CHANNEL_URL)?.[1];
      if (!fromUrl) continue;
      const channelId = normalizeYoutubeChannelId(fromUrl);
      if (looksLikeYoutubeChannelId(channelId)) {
        channelIds.add(channelId);
        break;
      }
    }
  }
  return [...channelIds];
}
