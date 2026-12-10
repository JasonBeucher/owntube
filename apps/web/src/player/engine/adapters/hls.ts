import type HlsType from "hls.js";
import type { HlsConfig } from "hls.js";
import { buildHlsSameOriginConfig } from "@/lib/hls-same-origin";
import { type HlsLevel, hlsStartLevel } from "@/player/core/quality";
import { detachSource } from "@/player/engine/adapters/native";
import type {
  AdapterCallbacks,
  AttachedSource,
} from "@/player/engine/adapters/types";

export type HlsModule = { default: typeof HlsType };

/** Low-latency live: a short back buffer, and hls.js keeps near the edge. */
const LIVE_CONFIG: Partial<HlsConfig> = {
  lowLatencyMode: true,
  backBufferLength: 8,
  maxBufferLength: 30,
  maxMaxBufferLength: 60,
};

/**
 * HLS through hls.js, with every playlist and segment fetched through the
 * app's same-origin proxies. Starts at the viewer's preferred height and
 * caps adaptive switching there, so a 1080p preference behaves the same on
 * HLS and progressive sources.
 */
export function attachHls(
  video: HTMLVideoElement,
  src: string,
  options: {
    loadHls: () => Promise<HlsModule>;
    appOrigin: string;
    isLive: boolean;
    preferredHeight: number | null;
  },
  callbacks: AdapterCallbacks,
): AttachedSource {
  let hls: HlsType | null = null;
  let destroyed = false;
  let mediaRecoveries = 0;
  let levels: HlsLevel[] = [];

  const publishLevels = () => {
    if (!hls) return;
    callbacks.onLevels(levels, hls.manualLevel);
  };

  void options.loadHls().then(({ default: Hls }) => {
    if (destroyed) return;
    hls = new Hls({
      ...buildHlsSameOriginConfig(options.appOrigin),
      ...(options.isLive ? LIVE_CONFIG : {}),
      renderTextTracksNatively: false,
    });
    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      if (!hls) return;
      levels = data.levels.map((level, index) => ({
        index,
        height: level.height,
        bitrate: level.bitrate,
      }));
      const cap = hlsStartLevel(levels, options.preferredHeight);
      if (cap >= 0) {
        hls.startLevel = cap;
        hls.autoLevelCapping = cap;
      }
      publishLevels();
    });
    hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
      callbacks.onAutoHeight(levels[data.level]?.height ?? null);
    });
    const publishAudio = () => {
      if (!hls) return;
      callbacks.onAudioTracks(
        hls.audioTracks.map((track, index) => ({
          id: `hls-audio-${index}`,
          label: track.name || track.lang || `Track ${index + 1}`,
        })),
        hls.audioTracks.length > 0 ? `hls-audio-${hls.audioTrack}` : null,
      );
    };
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, publishAudio);
    hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, publishAudio);
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal || !hls) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 1) {
        // A decoder hiccup is usually recoverable in place once.
        mediaRecoveries += 1;
        hls.recoverMediaError();
        return;
      }
      callbacks.onFailure(
        data.type === Hls.ErrorTypes.NETWORK_ERROR ? "network" : "media",
        data.details,
      );
    });
    hls.loadSource(src);
    hls.attachMedia(video);
  });

  return {
    kind: "hls",
    audible: video,
    play: () => video.play(),
    setLevel: (level) => {
      if (!hls) return;
      // -1 is Auto, capped at the viewer's preference again.
      if (level < 0) {
        hls.currentLevel = -1;
      } else {
        hls.autoLevelCapping = -1;
        hls.currentLevel = level;
      }
      publishLevels();
    },
    selectAudio: (id) => {
      const index = Number(id.replace("hls-audio-", ""));
      if (hls && Number.isInteger(index)) hls.audioTrack = index;
    },
    liveEdge: () => {
      if (!options.isLive) return null;
      if (hls?.liveSyncPosition != null) return hls.liveSyncPosition;
      const { seekable } = video;
      return seekable.length > 0 ? seekable.end(seekable.length - 1) : null;
    },
    debug: () => ({
      adapter: "hls",
      level: hls ? `${hls.currentLevel} (auto ${hls.autoLevelEnabled})` : "-",
      bandwidth: hls ? Math.round(hls.bandwidthEstimate / 1000) : 0,
      latency: hls?.latency ? hls.latency.toFixed(1) : "-",
    }),
    destroy: () => {
      destroyed = true;
      hls?.destroy();
      hls = null;
      detachSource(video);
    },
  };
}
