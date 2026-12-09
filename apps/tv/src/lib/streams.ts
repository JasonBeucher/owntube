import type { VideoDetail } from "@/lib/api";

type Source = VideoDetail["videoSources"][number];

/**
 * Split tracks share one native ExoPlayer clock through MergingMediaSource.
 */
export type StreamOption =
  | {
      id: string;
      label: string;
      height: number;
      kind: "auto";
      url: string;
      mimeType: string;
    }
  | { id: string; label: string; height: number; kind: "muxed"; url: string }
  | {
      id: string;
      label: string;
      height: number;
      kind: "split";
      url: string;
      audioUrl: string;
    };

const VIDEO_CODECS = /avc1|avc3|av01|vp8|vp9|vp09|hev1|hvc1|dvh1/;
const AUDIO_CODECS = /mp4a|opus|vorbis|flac|ac-3|ec-3/;

function codecsOf(source: Source): string {
  const match = source.mimeType?.match(/codecs\s*=\s*"([^"]+)"/i);
  return match?.[1]?.toLowerCase() ?? "";
}

function isManifest(url: string): boolean {
  return /\.m3u8|\.mpd|\/manifest\/(hls|dash)\//i.test(url);
}

function heightOf(source: { quality?: string; height?: number }): number {
  const fromLabel = source.quality?.match(/(\d{3,4})\s*p/i)?.[1];
  if (fromLabel) return Number(fromLabel);
  return source.height && source.height > 0 ? source.height : 0;
}

function labelOf(source: Source): string {
  const height = heightOf(source);
  if (!height) return source.quality?.trim() || "MP4";
  const fps =
    source.fps && source.fps > 30 ? String(Math.round(source.fps)) : "";
  return `${height}p${fps}`;
}

function isMuxed(source: Source): boolean {
  if (source.videoOnly || isManifest(source.url)) return false;
  if (source.mimeType?.toLowerCase().startsWith("audio/")) return false;
  const codecs = codecsOf(source);
  // A declared codec list without any audio codec is a video-only stream.
  return !codecs || AUDIO_CODECS.test(codecs);
}

function isVideoOnly(source: Source): boolean {
  if (!source.videoOnly || isManifest(source.url)) return false;
  const codecs = codecsOf(source);
  return !codecs || VIDEO_CODECS.test(codecs);
}

/** H.264 decodes in hardware on every TV box; AV1 often doesn't. */
function codecRank(source: Source): number {
  const blob = `${source.mimeType ?? ""}`.toLowerCase();
  if (/avc1|avc3|h264/.test(blob)) return 3;
  if (/vp9|vp09|webm/.test(blob)) return 2;
  if (/av01/.test(blob)) return 0;
  return 1;
}

function bestAudio(detail: VideoDetail): Source | undefined {
  const rank = (source: Source) =>
    (/mp4a|audio\/mp4/i.test(source.mimeType ?? "") ? 2 : 1) * 1e9 +
    (source.bitrate ?? 0);
  return [...detail.audioSources]
    .filter((source) => source.url)
    .sort((a, b) => rank(b) - rank(a))[0];
}

/** All playable options, best first: HLS auto, then each height once. */
export function buildStreamOptions(detail: VideoDetail): StreamOption[] {
  const options: StreamOption[] = [];
  if (detail.hlsUrl) {
    options.push({
      id: "auto",
      label: "Auto",
      height: Number.MAX_SAFE_INTEGER,
      kind: "auto",
      url: detail.hlsUrl,
      mimeType: "application/x-mpegURL",
    });
  }
  if (detail.dashUrl && detail.dashUrl !== detail.hlsUrl) {
    options.push({
      id: "dash",
      label: "Auto (DASH)",
      height: Number.MAX_SAFE_INTEGER,
      kind: "auto",
      url: detail.dashUrl,
      mimeType: "application/dash+xml",
    });
  }

  const byHeight = new Map<string, StreamOption>();
  for (const source of detail.videoSources.filter(isMuxed)) {
    const label = labelOf(source);
    if (!byHeight.has(label)) {
      byHeight.set(label, {
        id: `muxed-${label}`,
        label,
        height: heightOf(source),
        kind: "muxed",
        url: source.url,
      });
    }
  }

  const audio = bestAudio(detail);
  if (audio) {
    const videoOnly = detail.videoSources
      .filter(isVideoOnly)
      .sort((a, b) => codecRank(b) - codecRank(a));
    for (const source of videoOnly) {
      const label = labelOf(source);
      // Muxed wins at equal height: one player, nothing to keep in sync.
      if (byHeight.has(label)) continue;
      byHeight.set(label, {
        id: `split-${label}`,
        label,
        height: heightOf(source),
        kind: "split",
        url: source.url,
        audioUrl: audio.url,
      });
    }
  }

  return [
    ...options,
    ...[...byHeight.values()].sort((a, b) => b.height - a.height),
  ];
}

export type QualityPreference =
  | "best"
  | "1080p"
  | "720p"
  | "480p"
  | "360p"
  | "360p-muxed";

/**
 * Index of the option to start with. HLS adapts to the connection on its own,
 * so it is the default; an explicit lower cap picks the closest fixed height.
 */
export function pickInitialOption(
  options: StreamOption[],
  preference: QualityPreference,
): number {
  if (options.length === 0) return -1;
  const hasAuto = options[0]?.kind === "auto";
  if (preference === "360p-muxed") {
    const muxed = options.findIndex(
      (option) => option.kind === "muxed" && option.height <= 360,
    );
    if (muxed >= 0) return muxed;
  }
  if ((preference === "best" || preference === "1080p") && hasAuto) return 0;
  const cap =
    preference === "best"
      ? Number.MAX_SAFE_INTEGER
      : Number.parseInt(preference, 10);
  const fixed = options.findIndex(
    (option) => option.kind !== "auto" && option.height <= cap,
  );
  if (fixed >= 0) return fixed;
  return 0;
}
