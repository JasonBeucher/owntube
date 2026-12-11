import { createTRPCClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import { isIosLikeBrowser } from "@/lib/ios-playback";
import type { PlaybackEnvironment } from "@/player/core/source-selection";
import type {
  EngineDeps,
  ProgressReport,
} from "@/player/engine/create-player-engine";
import type { AppRouter } from "@/server/trpc/root";

/**
 * Plain tRPC client for the engine, which lives outside React. Plan and
 * SponsorBlock requests go through the same endpoint as the app's queries.
 */
let client: ReturnType<typeof createTRPCClient<AppRouter>> | null = null;

export function playerApi() {
  client ??= createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: "/api/trpc",
        transformer: superjson,
        maxURLLength: 2083,
      }),
    ],
  });
  return client;
}

/** Saves a signed-in viewer's progress; a lost report only costs one row. */
export function reportToHistory(report: ProgressReport): void {
  playerApi()
    .history.upsertEvent.mutate(report)
    .catch(() => {});
}

let environment: PlaybackEnvironment | null = null;

/** What this browser can play, sampled once. */
export function playbackEnvironment(): PlaybackEnvironment {
  if (environment) return environment;
  const probe = document.createElement("video");
  const scope = window as unknown as Record<string, unknown>;
  environment = {
    supportsMse:
      typeof scope.MediaSource === "function" ||
      typeof scope.ManagedMediaSource === "function",
    nativeHls: probe.canPlayType("application/vnd.apple.mpegurl") !== "",
    isIos: isIosLikeBrowser(),
  };
  return environment;
}

function subscribeLifecycle(
  listener: (event: "hidden" | "leave") => void,
): () => void {
  const onVisibility = () => {
    if (document.visibilityState === "hidden") listener("hidden");
  };
  const onPageHide = () => listener("leave");
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onPageHide);
  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onPageHide);
  };
}

function createVideo(): HTMLVideoElement {
  const video = document.createElement("video");
  video.className = "block size-full object-contain";
  return video;
}

/** Engine dependencies backed by the real browser. */
export function browserEngineDeps(
  overrides: Partial<EngineDeps> = {},
): EngineDeps {
  const api = playerApi();
  return {
    createVideo,
    createAudio: () => document.createElement("audio"),
    parking: null,
    env: playbackEnvironment(),
    appOrigin: window.location.origin,
    loadHls: () => import("hls.js"),
    fetchPlan: (request) => api.playback.plan.query(request),
    fetchSegments: (input) => api.sponsorblock.segments.query(input),
    fetchText: async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    },
    now: () => Date.now(),
    timers: {
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (handle) => window.clearTimeout(handle as number),
      setInterval: (callback, ms) => window.setInterval(callback, ms),
      clearInterval: (handle) => window.clearInterval(handle as number),
    },
    storage: safeLocalStorage(),
    languages: navigator.languages ?? [navigator.language],
    mediaSession: null,
    persistVolume: false,
    subscribeLifecycle,
    ...overrides,
  };
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
