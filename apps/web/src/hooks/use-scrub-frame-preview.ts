"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  type ScrubFrameStyle,
  scrubFrameMarkers,
  scrubFrameStyleAt,
} from "@/lib/video-scrub-frames";
import type { VideoStoryboard } from "@/server/services/proxy.types";

export type ScrubFramePreview = ScrubFrameStyle;

export type ScrubPreviewConfig = {
  streamSrc: string;
  poster?: string;
  primeFrames?: () => void;
  frameAt?: (timeSeconds: number) => ScrubFramePreview | null;
};

function useScrubStoryboardFrameAt(
  videoId: string,
  durationSeconds: number | undefined,
  storyboard: VideoStoryboard | undefined,
) {
  useEffect(() => {
    if (!storyboard || !durationSeconds || durationSeconds <= 0) return;
    for (const t of scrubFrameMarkers(durationSeconds)) {
      const style = scrubFrameStyleAt(videoId, t, durationSeconds, storyboard);
      const img = new Image();
      img.src = style.url;
    }
  }, [videoId, durationSeconds, storyboard]);

  return useCallback(
    (timeSeconds: number): ScrubFramePreview | null => {
      if (!storyboard || !durationSeconds || durationSeconds <= 0) return null;
      return scrubFrameStyleAt(
        videoId,
        timeSeconds,
        durationSeconds,
        storyboard,
      );
    },
    [videoId, durationSeconds, storyboard],
  );
}

type GeneratedFrameCache = {
  frames: Map<number, string>;
  frameSize: { width: number; height: number };
  /** Set while a capture loop fills this cache; aborting it stops the loop. */
  capture: AbortController | null;
  /** Capture ran to the end (or the stream failed): never restarted. */
  done: boolean;
};

/**
 * Frames are JPEG data URLs, one per 5 s of video, so a long video weighs
 * megabytes: keep only the most recently used streams.
 */
const MAX_GENERATED_FRAME_CACHES = 3;

const generatedFrameCaches = new Map<string, GeneratedFrameCache>();
const generatedFrameTickListeners = new Set<() => void>();
let generatedFrameTick = 0;

function subscribeGeneratedFrameTick(onStoreChange: () => void) {
  generatedFrameTickListeners.add(onStoreChange);
  return () => {
    generatedFrameTickListeners.delete(onStoreChange);
  };
}

function getGeneratedFrameTickSnapshot() {
  return generatedFrameTick;
}

function bumpGeneratedFrameTick() {
  generatedFrameTick += 1;
  for (const listener of generatedFrameTickListeners) {
    listener();
  }
}

function generatedFrameCacheKey(
  streamSrc: string,
  durationSeconds: number,
): string {
  return `${streamSrc}\0${durationSeconds}`;
}

/** Returns the stream's cache, creating it and marking it most recently used. */
function getGeneratedFrameCache(
  streamSrc: string,
  durationSeconds: number,
): GeneratedFrameCache {
  const key = generatedFrameCacheKey(streamSrc, durationSeconds);
  const cache = generatedFrameCaches.get(key) ?? {
    frames: new Map(),
    frameSize: { width: 160, height: 90 },
    capture: null,
    done: false,
  };
  // Map iteration follows insertion order: re-inserting marks it most recent.
  generatedFrameCaches.delete(key);
  generatedFrameCaches.set(key, cache);
  for (const [staleKey, stale] of generatedFrameCaches) {
    if (generatedFrameCaches.size <= MAX_GENERATED_FRAME_CACHES) break;
    stale.capture?.abort();
    generatedFrameCaches.delete(staleKey);
  }
  return cache;
}

/** Resolves on `eventName`; rejects on a media error or when aborted. */
function waitForMediaEvent(
  video: HTMLVideoElement,
  eventName: "loadedmetadata" | "seeked",
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const cleanup = () => {
      video.removeEventListener(eventName, onDone);
      video.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    const onDone = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("scrub frame stream failed"));
    };
    const onAbort = () => {
      cleanup();
      reject(signal.reason);
    };
    video.addEventListener(eventName, onDone);
    video.addEventListener("error", onError);
    signal.addEventListener("abort", onAbort);
  });
}

function useGeneratedScrubFrameAt(
  streamSrc: string | undefined,
  durationSeconds: number | undefined,
) {
  const frameTick = useSyncExternalStore(
    subscribeGeneratedFrameTick,
    getGeneratedFrameTickSnapshot,
    getGeneratedFrameTickSnapshot,
  );
  const ownedCaptureRef = useRef<AbortController | null>(null);

  // Stop the capture this instance started when its stream changes or it
  // unmounts; frames captured so far stay cached and a later prime resumes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: streamSrc/durationSeconds identify the capture to cancel.
  useEffect(() => {
    return () => {
      ownedCaptureRef.current?.abort();
      ownedCaptureRef.current = null;
    };
  }, [streamSrc, durationSeconds]);

  const capture = useCallback(async () => {
    if (!streamSrc || !durationSeconds || durationSeconds <= 0) return;
    const cache = getGeneratedFrameCache(streamSrc, durationSeconds);
    if (cache.done) return;
    if (cache.capture && !cache.capture.signal.aborted) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const controller = new AbortController();
    const { signal } = controller;
    cache.capture = controller;
    ownedCaptureRef.current = controller;
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    video.src = streamSrc;

    try {
      await waitForMediaEvent(video, "loadedmetadata", signal);
      const vw = Math.max(1, Math.floor(video.videoWidth || 160));
      const vh = Math.max(1, Math.floor(video.videoHeight || 90));
      const targetWidth = 160;
      const targetHeight = Math.max(1, Math.round((targetWidth * vh) / vw));
      cache.frameSize = { width: targetWidth, height: targetHeight };
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const markers = scrubFrameMarkers(durationSeconds, 5);
      for (const marker of markers) {
        // Resuming after a cancelled capture: skip frames already taken.
        if (cache.frames.has(marker)) continue;
        const seeked = waitForMediaEvent(video, "seeked", signal);
        video.currentTime = Math.max(
          0,
          Math.min(marker, durationSeconds - 0.05),
        );
        await seeked;
        try {
          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
          const data = canvas.toDataURL("image/jpeg", 0.62);
          cache.frames.set(marker, data);
          bumpGeneratedFrameTick();
        } catch {
          // ignore single-frame failures
        }
      }
    } catch {
      // cancelled, or the stream failed: keep the frames captured so far
    } finally {
      if (!signal.aborted) cache.done = true;
      if (cache.capture === controller) cache.capture = null;
      if (ownedCaptureRef.current === controller) {
        ownedCaptureRef.current = null;
      }
      // Detaching the source stops the offscreen element from buffering.
      video.removeAttribute("src");
      video.load();
    }
  }, [streamSrc, durationSeconds]);

  const frameAt = useCallback(
    (timeSeconds: number): ScrubFramePreview | null => {
      void frameTick;
      if (!streamSrc || !durationSeconds || durationSeconds <= 0) return null;
      const cache = generatedFrameCaches.get(
        generatedFrameCacheKey(streamSrc, durationSeconds),
      );
      if (!cache) return null;
      const bucket = Math.max(0, Math.floor(timeSeconds / 5) * 5);
      const direct = cache.frames.get(bucket);
      if (direct) {
        return {
          url: direct,
          width: cache.frameSize.width,
          height: cache.frameSize.height,
        };
      }
      return null;
    },
    [streamSrc, durationSeconds, frameTick],
  );

  return { frameAt, primeFrames: capture, frameTick };
}

export function useScrubFramePreview({
  videoId,
  durationSeconds,
  storyboard,
  scrubPreviewStreamSrc,
}: {
  videoId: string;
  durationSeconds?: number;
  storyboard?: VideoStoryboard;
  scrubPreviewStreamSrc?: string;
}) {
  const storyboardFrameAt = useScrubStoryboardFrameAt(
    videoId,
    durationSeconds,
    storyboard,
  );
  const generated = useGeneratedScrubFrameAt(
    scrubPreviewStreamSrc,
    durationSeconds,
  );

  const frameAt = useCallback(
    (timeSeconds: number): ScrubFramePreview | null => {
      if (storyboard) {
        return generated.frameAt(timeSeconds) ?? storyboardFrameAt(timeSeconds);
      }
      return generated.frameAt(timeSeconds);
    },
    [storyboard, generated.frameAt, storyboardFrameAt],
  );

  return {
    frameAt,
    primeFrames: generated.primeFrames,
    frameTick: generated.frameTick,
  };
}

export function mergeScrubPreview(
  streamSrc: string,
  poster: string | undefined,
  primeFrames: (() => void) | undefined,
  frameAt: ((timeSeconds: number) => ScrubFramePreview | null) | undefined,
): ScrubPreviewConfig {
  return {
    streamSrc,
    ...(poster ? { poster } : {}),
    ...(primeFrames ? { primeFrames } : {}),
    ...(frameAt ? { frameAt } : {}),
  };
}
