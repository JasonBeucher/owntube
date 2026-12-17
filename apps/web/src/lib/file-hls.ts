import { defaultAudioSource } from "@/lib/pick-playback";
import type { FileFragment } from "@/lib/sidx";
import type { ByteRange, VideoDetail } from "@/server/services/proxy.types";

/**
 * HLS over the fragmented MP4 files of a video (YouTube's DASH files), without
 * touching them: each playlist points at byte ranges of one file, taken from
 * its fragment index. Safari plays such a file given as plain `src` only after
 * reading the head of every fragment, one request each; given the playlist, it
 * starts with the first fragment. It also plays picture and sound in one
 * element, where a split pair needs two.
 */

type StreamSource = VideoDetail["videoSources"][number];

export type FileHlsTrack = {
  url: string;
  initRange: ByteRange;
  indexRange: ByteRange;
  /** RFC 6381 codec string, such as `avc1.4D401F`. */
  codec: string;
  bitrate: number;
};

export type FileHlsVideo = FileHlsTrack & {
  /** Quality rung as the menu names it: 720 for `720p60`. */
  rung: number;
  width?: number;
  height?: number;
  fps?: number;
};

export type FileHlsSources = { videos: FileHlsVideo[]; audio: FileHlsTrack };

/** A player starts on the first variant listed: one that loads fast anywhere. */
const START_BITRATE = 2_500_000;

function codecOf(mimeType: string | undefined, family: string): string | null {
  const codecs = /codecs\s*=\s*"([^"]+)"/i.exec(mimeType ?? "")?.[1]?.trim();
  if (!codecs || codecs.includes(",")) return null;
  return codecs.toLowerCase().startsWith(family) ? codecs : null;
}

function track(source: StreamSource, family: string): FileHlsTrack | null {
  const container = family === "mp4a" ? "audio/mp4" : "video/mp4";
  if (!source.mimeType?.toLowerCase().startsWith(container)) return null;
  const codec = codecOf(source.mimeType, family);
  if (!codec || !source.initRange || !source.indexRange) return null;
  return {
    url: source.url,
    initRange: source.initRange,
    indexRange: source.indexRange,
    codec,
    bitrate: Math.round(source.bitrate ?? 0),
  };
}

function rungOf(source: StreamSource): number {
  const labelled = /(\d{3,4})\s*p/i.exec(source.quality ?? "")?.[1];
  if (labelled) return Number(labelled);
  if (source.width && source.height) {
    return Math.min(source.width, source.height);
  }
  return source.height ?? 0;
}

/**
 * The files of a video that HLS can point at: H.264 pictures up to
 * `maxHeight` (null = any) and the default AAC sound, each with its fragment
 * index. Null when upstream gives no such pair.
 */
export function fileHlsSources(
  detail: VideoDetail,
  maxHeight: number | null,
): FileHlsSources | null {
  if (detail.isLive) return null;
  const audios = (detail.audioSources ?? []).filter(
    (source) => track(source, "mp4a") !== null,
  );
  const defaultAudio = defaultAudioSource(audios);
  const audio = defaultAudio ? track(defaultAudio, "mp4a") : null;
  if (!audio) return null;

  // One file per rung and frame rate: the richest of its duplicates.
  const byRung = new Map<string, FileHlsVideo>();
  for (const source of detail.videoSources) {
    const base = source.videoOnly ? track(source, "avc1") : null;
    if (!base || base.bitrate <= 0) continue;
    const video: FileHlsVideo = {
      ...base,
      rung: rungOf(source),
      width: source.width,
      height: source.height,
      fps: source.fps,
    };
    const key = `${video.rung}@${video.fps ?? 0}`;
    const known = byRung.get(key);
    if (!known || video.bitrate > known.bitrate) byRung.set(key, video);
  }
  const all = [...byRung.values()].sort((a, b) => a.bitrate - b.bitrate);
  if (all.length === 0) return null;
  const allowed =
    maxHeight === null ? all : all.filter((video) => video.rung <= maxHeight);
  const kept = allowed.length > 0 ? allowed : all.slice(0, 1);

  const start =
    kept.findLast((video) => video.bitrate <= START_BITRATE) ?? kept[0];
  return {
    videos: [start, ...kept.filter((video) => video !== start)],
    audio,
  };
}

/**
 * The app's own path to a file, when ranged reads of it go straight to its
 * googlevideo host (`/invidious/videoplayback?…&host=…`). Null otherwise.
 */
export function fileHlsMediaPath(
  routedUrl: string,
  appOrigin: string,
): string | null {
  let url: URL;
  try {
    url = new URL(routedUrl, appOrigin);
    if (url.origin !== new URL(appOrigin).origin) return null;
  } catch {
    return null;
  }
  if (url.pathname !== "/invidious/videoplayback") return null;
  if (!url.searchParams.get("host")) return null;
  // Playlist lines and quoted attributes cannot carry these.
  if (/["\s]/.test(url.search)) return null;
  return `${url.pathname}${url.search}`;
}

export const FILE_HLS_PATH = "/file-hls";

/** The master playlist of a video, for a plan's HLS candidate. */
export function fileHlsMasterUrl(
  videoId: string,
  maxHeight: number | null,
  appOrigin: string,
): string {
  const url = new URL(FILE_HLS_PATH, appOrigin);
  url.searchParams.set("v", videoId);
  if (maxHeight !== null) url.searchParams.set("max", String(maxHeight));
  return url.toString();
}

function rangeParam(range: ByteRange): string {
  return `${range.start}-${range.end}`;
}

/** The playlist of one file, relative to the app's origin. */
export function fileHlsMediaPlaylistUri(
  mediaPath: string,
  ranges: { initRange: ByteRange; indexRange: ByteRange },
): string {
  const query = new URLSearchParams({
    src: mediaPath,
    init: rangeParam(ranges.initRange),
    index: rangeParam(ranges.indexRange),
  });
  return `${FILE_HLS_PATH}?${query.toString()}`;
}

export type FileHlsPlaylists = {
  videos: (FileHlsVideo & { uri: string })[];
  audio: FileHlsTrack & { uri: string };
};

/**
 * Each file with the address of its playlist. `route` gives the address a
 * browser reads a file at. Null when a file is not read through the app's
 * direct path: its fragments could then not be fetched as byte ranges.
 */
export function fileHlsPlaylists(
  sources: FileHlsSources,
  route: (url: string) => string,
  appOrigin: string,
): FileHlsPlaylists | null {
  const uriOf = (file: FileHlsTrack): string | null => {
    const mediaPath = fileHlsMediaPath(route(file.url), appOrigin);
    return mediaPath ? fileHlsMediaPlaylistUri(mediaPath, file) : null;
  };
  const audioUri = uriOf(sources.audio);
  if (!audioUri) return null;
  const videos: FileHlsPlaylists["videos"] = [];
  for (const video of sources.videos) {
    const uri = uriOf(video);
    if (!uri) return null;
    videos.push({ ...video, uri });
  }
  return { videos, audio: { ...sources.audio, uri: audioUri } };
}

/**
 * The master playlist: one variant per picture file, in the order given (a
 * player starts on the first), all sharing the one sound file.
 */
export function fileHlsMasterPlaylist({
  videos,
  audio,
}: FileHlsPlaylists): string {
  const lines = [
    "#EXTM3U",
    "#EXT-X-VERSION:7",
    "#EXT-X-INDEPENDENT-SEGMENTS",
    `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Audio",DEFAULT=YES,AUTOSELECT=YES,URI="${audio.uri}"`,
  ];
  for (const video of videos) {
    const attributes = [
      `BANDWIDTH=${video.bitrate + audio.bitrate}`,
      `CODECS="${video.codec},${audio.codec}"`,
      ...(video.width && video.height
        ? [`RESOLUTION=${video.width}x${video.height}`]
        : []),
      ...(video.fps ? [`FRAME-RATE=${video.fps.toFixed(3)}`] : []),
      'AUDIO="audio"',
    ];
    lines.push(`#EXT-X-STREAM-INF:${attributes.join(",")}`, video.uri);
  }
  return `${lines.join("\n")}\n`;
}

/** The playlist of one file: its header, then each fragment as a byte range. */
export function fileHlsMediaPlaylist(
  mediaPath: string,
  initRange: ByteRange,
  fragments: readonly FileFragment[],
): string {
  const longest = Math.max(
    ...fragments.map((fragment) => fragment.durationSeconds),
  );
  const lines = [
    "#EXTM3U",
    "#EXT-X-VERSION:7",
    `#EXT-X-TARGETDURATION:${Math.ceil(longest)}`,
    "#EXT-X-MEDIA-SEQUENCE:0",
    "#EXT-X-PLAYLIST-TYPE:VOD",
    "#EXT-X-INDEPENDENT-SEGMENTS",
    `#EXT-X-MAP:URI="${mediaPath}",BYTERANGE="${initRange.end - initRange.start + 1}@${initRange.start}"`,
  ];
  for (const fragment of fragments) {
    lines.push(
      `#EXTINF:${fragment.durationSeconds.toFixed(5)},`,
      `#EXT-X-BYTERANGE:${fragment.size}@${fragment.offset}`,
      mediaPath,
    );
  }
  lines.push("#EXT-X-ENDLIST");
  return `${lines.join("\n")}\n`;
}
