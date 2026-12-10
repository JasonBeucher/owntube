import type {
  AdapterCallbacks,
  AttachedSource,
} from "@/player/engine/adapters/types";

/** `MediaError.code` values (the constants are missing outside browsers). */
const MEDIA_ERR_ABORTED = 1;
const MEDIA_ERR_DECODE = 3;

export function detachSource(video: HTMLMediaElement): void {
  video.removeAttribute("src");
  video.load();
}

/**
 * Error from a media element as a recovery input. A 403 on an expired
 * signed URL surfaces as "source not supported", so everything except a
 * decode error is treated as a network failure: recovery then tries one
 * fresh plan before giving the source up.
 */
export function failureFromMediaError(element: HTMLMediaElement) {
  const code = element.error?.code ?? 0;
  if (code === MEDIA_ERR_ABORTED) return null;
  return code === MEDIA_ERR_DECODE ? ("media" as const) : ("network" as const);
}

/** A muxed file, or an HLS manifest on browsers that play it themselves. */
export function attachNative(
  video: HTMLVideoElement,
  src: string,
  callbacks: AdapterCallbacks,
): AttachedSource {
  const onError = () => {
    const failure = failureFromMediaError(video);
    if (failure) {
      callbacks.onFailure(failure, video.error?.message || "media error");
    }
  };
  video.addEventListener("error", onError);
  video.src = src;
  video.load();
  callbacks.onLevels([], -1);
  callbacks.onAudioTracks([], null);

  return {
    kind: "native",
    audible: video,
    play: () => video.play(),
    setLevel: () => {},
    selectAudio: () => {},
    liveEdge: () => {
      const { seekable } = video;
      if (!Number.isFinite(video.duration) && seekable.length > 0) {
        return seekable.end(seekable.length - 1);
      }
      return null;
    },
    debug: () => ({ adapter: "native", src: video.currentSrc }),
    destroy: () => {
      video.removeEventListener("error", onError);
      detachSource(video);
    },
  };
}
