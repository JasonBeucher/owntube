import {
  fileHlsMasterPlaylist,
  fileHlsMediaPath,
  fileHlsMediaPlaylist,
  fileHlsPlaylists,
  fileHlsSources,
} from "@/lib/file-hls";
import { toProxiedOrDirectPlayback } from "@/lib/invidious-proxy";
import { parseSidx } from "@/lib/sidx";
import type { RequestOrigin } from "@/server/request-origin";
import {
  googlevideoUrlFromVideoplaybackQuery,
  openGooglevideoStream,
} from "@/server/services/googlevideo-stream";
import type { ByteRange, VideoDetail } from "@/server/services/proxy.types";

/**
 * The playlists of the HLS written over a video's files (`lib/file-hls.ts`),
 * kept in memory: a file's playlist never changes, since its address carries
 * the file's signature, and a master playlist stays good as long as the
 * signed addresses it lists, which last for hours.
 */

/** A three-hour video indexes about 2000 fragments, 12 bytes each. */
const MAX_INDEX_BYTES = 512 * 1024;
const MAX_KEPT_PLAYLISTS = 256;
const MASTER_KEPT_MS = 30 * 60_000;
/** A read started ahead of its asker has no request to end with. */
const READ_TIMEOUT_MS = 10_000;

const mediaPlaylists = new Map<string, string>();
const mediaPlaylistsUnderWay = new Map<string, Promise<string | null>>();
const masterPlaylists = new Map<string, { body: string; until: number }>();

function keep<Value>(kept: Map<string, Value>, key: string, value: Value) {
  kept.delete(key);
  if (kept.size >= MAX_KEPT_PLAYLISTS) {
    const oldest = kept.keys().next().value;
    if (oldest !== undefined) kept.delete(oldest);
  }
  kept.set(key, value);
}

export type FileHlsMediaFile = {
  mediaPath: string;
  file: URL;
  initRange: ByteRange;
  indexRange: ByteRange;
};

function parseRangeParam(value: string | null): ByteRange | null {
  const match = /^(\d+)-(\d+)$/.exec(value ?? "");
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
  return end >= start ? { start, end } : null;
}

/**
 * Reads the query of one file's playlist (`src`, `init`, `index`). Null when
 * it names anything but the app's own path to a googlevideo file.
 */
export function fileHlsMediaFileFromQuery(
  query: URLSearchParams,
  appOrigin: string,
): FileHlsMediaFile | null {
  const src = query.get("src") ?? "";
  const initRange = parseRangeParam(query.get("init"));
  const indexRange = parseRangeParam(query.get("index"));
  const mediaPath = src.startsWith("/")
    ? fileHlsMediaPath(src, appOrigin)
    : null;
  const file = mediaPath
    ? googlevideoUrlFromVideoplaybackQuery(
        new URL(mediaPath, appOrigin).searchParams,
      )
    : null;
  if (!initRange || !indexRange || !mediaPath || !file) return null;
  if (indexRange.end - indexRange.start >= MAX_INDEX_BYTES) return null;
  return { mediaPath, file, initRange, indexRange };
}

async function readMediaPlaylist({
  mediaPath,
  file,
  initRange,
  indexRange,
}: FileHlsMediaFile): Promise<string | null> {
  const index = await openGooglevideoStream(
    file,
    { range: `bytes=${indexRange.start}-${indexRange.end}`, accept: null },
    AbortSignal.timeout(READ_TIMEOUT_MS),
  );
  if (!index) return null;
  const bytes = new Uint8Array(await new Response(index.body).arrayBuffer());
  const fragments =
    index.status === 206 ? parseSidx(bytes, indexRange.start) : null;
  return fragments
    ? fileHlsMediaPlaylist(mediaPath, initRange, fragments)
    : null;
}

/**
 * The playlist of one file, from its fragment index; null when the index
 * cannot be read. Read once: a second asker joins the read under way.
 */
export function fileHlsMediaPlaylistOf(
  media: FileHlsMediaFile,
): Promise<string | null> {
  const { mediaPath, initRange, indexRange } = media;
  const key = `${mediaPath} ${initRange.start}-${initRange.end} ${indexRange.start}-${indexRange.end}`;
  const known = mediaPlaylists.get(key);
  if (known) return Promise.resolve(known);
  const underWay = mediaPlaylistsUnderWay.get(key);
  if (underWay) return underWay;
  const read = readMediaPlaylist(media)
    .catch(() => null)
    .then((body) => {
      if (body) keep(mediaPlaylists, key, body);
      return body;
    })
    .finally(() => mediaPlaylistsUnderWay.delete(key));
  mediaPlaylistsUnderWay.set(key, read);
  return read;
}

function masterKey(
  videoId: string,
  maxHeight: number | null,
  appOrigin: string,
): string {
  return `${videoId} ${maxHeight ?? "best"} ${appOrigin}`;
}

/** The master playlist written earlier for this video, while it is still good. */
export function knownFileHlsMaster(
  videoId: string,
  maxHeight: number | null,
  appOrigin: string,
): string | null {
  const key = masterKey(videoId, maxHeight, appOrigin);
  const known = masterPlaylists.get(key);
  if (!known) return null;
  if (known.until > Date.now()) return known.body;
  masterPlaylists.delete(key);
  return null;
}

/**
 * Writes the master playlist of a video and starts reading the playlists a
 * player asks for first: the starting variant's and the sound's. Those reads
 * also leave a connection open to the video's googlevideo host, where the
 * first fragments are fetched next. Null when the video has no such files.
 */
export function prepareFileHls(
  detail: VideoDetail,
  maxHeight: number | null,
  origin: RequestOrigin,
): string | null {
  const sources = fileHlsSources(detail, maxHeight);
  const playlists = sources
    ? fileHlsPlaylists(
        sources,
        (url) =>
          toProxiedOrDirectPlayback(
            url,
            origin.appOrigin,
            origin.requestHost,
            detail,
          ),
        origin.appOrigin,
      )
    : null;
  if (!playlists) return null;
  for (const first of [playlists.videos[0], playlists.audio]) {
    const media = first
      ? fileHlsMediaFileFromQuery(
          new URL(first.uri, origin.appOrigin).searchParams,
          origin.appOrigin,
        )
      : null;
    if (media) void fileHlsMediaPlaylistOf(media);
  }
  const body = fileHlsMasterPlaylist(playlists);
  keep(
    masterPlaylists,
    masterKey(detail.videoId, maxHeight, origin.appOrigin),
    {
      body,
      until: Date.now() + MASTER_KEPT_MS,
    },
  );
  return body;
}

export function clearFileHlsPlaylistsForTests(): void {
  mediaPlaylists.clear();
  mediaPlaylistsUnderWay.clear();
  masterPlaylists.clear();
}
