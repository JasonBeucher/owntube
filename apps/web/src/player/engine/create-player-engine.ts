import { createStore, type StoreApi } from "zustand/vanilla";
import {
  attachPeakLimiter,
  isSameOriginMediaSrc,
} from "@/lib/audio-peak-limiter";
import {
  readPlayerMediaPrefs,
  writePlayerMediaPrefs,
} from "@/lib/player-media-prefs";
import { volumeGainFor } from "@/lib/player-volume-gain";
import type { SponsorBlockSegment } from "@/lib/sponsorblock";
import { alternateLiveUpstream } from "@/lib/upstream-playback-catalog";
import { frameStepSeconds, nextPlaybackRate } from "@/player/core/hotkeys";
import {
  INITIAL_MEDIA_STATE,
  type MediaEvent,
  type MediaState,
  reduceMediaState,
} from "@/player/core/media-state";
import {
  createPlayClock,
  historyProgress,
  playedSeconds,
  type ReportReason,
  shouldReport,
} from "@/player/core/progress";
import type { HlsLevel, QualityTarget } from "@/player/core/quality";
import { decideRecovery, type FailureKind } from "@/player/core/recovery";
import {
  type AdapterKind,
  adapterFor,
  type PlaybackEnvironment,
  type SourceKind,
  selectInitialCandidate,
  usableCandidates,
} from "@/player/core/source-selection";
import { sponsorAction } from "@/player/core/sponsor";
import { type Cue, defaultCaptionTrack, parseVtt } from "@/player/core/vtt";
import { attachHls, type HlsModule } from "@/player/engine/adapters/hls";
import { attachNative } from "@/player/engine/adapters/native";
import { attachSplit } from "@/player/engine/adapters/split";
import type {
  AdapterCallbacks,
  AttachedSource,
  AudioTrackOption,
} from "@/player/engine/adapters/types";
import {
  claimAudioFocus,
  releaseAudioFocus,
} from "@/player/engine/audio-focus";
import { moveInto } from "@/player/engine/move-into";
import type {
  PlaybackPlan,
  PlaybackPlanResult,
  PlaybackPurpose,
  SourceCandidate,
} from "@/server/playback/plan.types";
import type { UpstreamPlaybackSource } from "@/server/services/proxy.types";

/** Places a player can show its video, in the order the video goes to. */
export type SlotName = "watch" | "shorts" | "mini" | "preview";
const SLOT_PRIORITY: readonly SlotName[] = [
  "watch",
  "shorts",
  "mini",
  "preview",
];

/** No progress this long while the viewer wants to play means a stall. */
export const STALL_TIMEOUT_MS = 12_000;
const TICK_MS = 1_000;
const CAPTIONS_KEY = "owntube:captions";

/**
 * The element's duration, or 0 before the metadata arrives. NaN would break
 * equality checks downstream (`NaN !== NaN` re-renders store subscribers).
 */
const knownDuration = (duration: number) =>
  Number.isNaN(duration) ? 0 : duration;

export type ProgressReport = {
  videoId: string;
  channelId: string;
  durationWatched: number;
  positionSeconds: number;
  videoDurationSeconds: number;
  completed: boolean;
  isShort: boolean;
  videoTitle?: string;
  channelName?: string;
};

export type PlanRequest = {
  videoId: string;
  purpose: PlaybackPurpose;
  refresh?: boolean;
  preferUpstream?: UpstreamPlaybackSource;
};

export type Timers = {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
};

export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

/** Everything the engine needs from its surroundings, injected so tests run without a browser. */
export type EngineDeps = {
  createVideo: () => HTMLVideoElement;
  createAudio: () => HTMLAudioElement;
  /** Off-screen node holding the video while no surface shows it; null for previews. */
  parking: HTMLElement | null;
  env: PlaybackEnvironment;
  appOrigin: string;
  loadHls: () => Promise<HlsModule>;
  fetchPlan: (request: PlanRequest) => Promise<PlaybackPlanResult>;
  fetchSegments: (input: {
    videoId: string;
    categories: SponsorBlockSegment["category"][];
    durationSeconds?: number;
  }) => Promise<SponsorBlockSegment[]>;
  fetchText: (url: string) => Promise<string>;
  now: () => number;
  timers: Timers;
  storage: KeyValueStore | null;
  /** Languages the viewer reads, best first (navigator.languages). */
  languages: readonly string[];
  /** Only the main engine drives the OS media controls. */
  mediaSession: MediaSession | null;
  /** Previews and Shorts stay muted and don't change the saved volume. */
  persistVolume: boolean;
  /** Visibility and page exit, so progress is saved when the viewer leaves. */
  subscribeLifecycle: (
    listener: (event: "hidden" | "leave") => void,
  ) => () => void;
};

export type EngineState = {
  plan: PlaybackPlan | null;
  candidateId: string | null;
  adapter: AdapterKind | null;
  media: MediaState;
  currentTime: number;
  /** 0 while unknown, Infinity for live streams. */
  duration: number;
  bufferedEnd: number;
  liveEdge: number | null;
  /** Slider position 0..1; the element gain follows a curve. */
  volume: number;
  muted: boolean;
  rate: number;
  levels: HlsLevel[];
  level: number;
  autoHeight: number | null;
  audioTracks: AudioTrackOption[];
  audioId: string | null;
  captionsId: string | null;
  cues: Cue[];
  segments: SponsorBlockSegment[];
  /** A segment under the playhead the viewer can skip by hand. */
  sponsorOffer: { segment: SponsorBlockSegment; seekTo: number } | null;
  /** The last automatic skip, for the "Skipped · Undo" notice. */
  lastSkip: { segment: SponsorBlockSegment; at: number } | null;
  /** Set once every source failed; the UI offers a retry. */
  failure: string | null;
  videoSize: { width: number; height: number } | null;
  slot: SlotName | null;
  pictureInPicture: boolean;
  scrubbing: boolean;
};

export type LoadOptions = {
  startAt?: number;
  autoplay?: boolean;
  /** `?source=hls|muxed|split`, to test one path on purpose. */
  override?: SourceKind | null;
};

export type PlayerEngine = {
  store: StoreApi<EngineState>;
  video: HTMLVideoElement;
  load(plan: PlaybackPlan, options?: LoadOptions): void;
  /** Reloads the current video from a fresh plan, after the viewer hits Retry. */
  retry(): void;
  unload(): void;
  play(): void;
  pause(): void;
  togglePlay(): void;
  seek(seconds: number): void;
  seekBy(delta: number): void;
  seekToFraction(fraction: number): void;
  setScrubbing(scrubbing: boolean): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  toggleMute(): void;
  setRate(rate: number): void;
  stepRate(delta: number): void;
  frameStep(direction: 1 | -1): void;
  selectQuality(target: QualityTarget): void;
  selectAudio(id: string): void;
  selectCaptions(id: string | null): void;
  toggleCaptions(): void;
  skipSponsor(): void;
  undoSkip(): void;
  dismissSkip(): void;
  goLive(): void;
  togglePictureInPicture(): void;
  /** Shows the video in `element`; returns the cleanup that gives it back. */
  attachSurface(slot: SlotName, element: HTMLElement): () => void;
  setReporter(reporter: ((report: ProgressReport) => void) | null): void;
  setNextHandler(handler: (() => void) | null): void;
  debug(): Record<string, string | number>;
  destroy(): void;
};

/** State before anything loads; what server renders and hydration read. */
export const IDLE_ENGINE_STATE: EngineState = initialState(1, false);

function initialState(volume: number, muted: boolean): EngineState {
  return {
    plan: null,
    candidateId: null,
    adapter: null,
    media: INITIAL_MEDIA_STATE,
    currentTime: 0,
    duration: 0,
    bufferedEnd: 0,
    liveEdge: null,
    volume,
    muted,
    rate: 1,
    levels: [],
    level: -1,
    autoHeight: null,
    audioTracks: [],
    audioId: null,
    captionsId: null,
    cues: [],
    segments: [],
    sponsorOffer: null,
    lastSkip: null,
    failure: null,
    videoSize: null,
    slot: null,
    pictureInPicture: false,
    scrubbing: false,
  };
}

function readCaptionLanguage(storage: KeyValueStore | null): string | null {
  try {
    const raw = storage?.getItem(CAPTIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { language?: unknown };
    return typeof parsed.language === "string" ? parsed.language : null;
  } catch {
    return null;
  }
}

function writeCaptionLanguage(
  storage: KeyValueStore | null,
  language: string | null,
): void {
  try {
    storage?.setItem(CAPTIONS_KEY, JSON.stringify({ language }));
  } catch {
    /* private mode or quota: captions just won't come back on their own */
  }
}

/**
 * One player: a `<video>` it owns for its whole life, the adapter feeding
 * it, and a store the UI reads. The video moves between surfaces (watch
 * page, Shorts, mini player) instead of being recreated, so playback never
 * restarts when the viewer navigates.
 */
export function createPlayerEngine(deps: EngineDeps): PlayerEngine {
  const saved = deps.persistVolume
    ? readPlayerMediaPrefs()
    : { volume: 1, muted: true };
  const store = createStore<EngineState>(() =>
    initialState(saved.volume, saved.muted),
  );
  const get = store.getState;
  const set = (partial: Partial<EngineState>) => store.setState(partial);
  const dispatch = (event: MediaEvent) =>
    set({ media: reduceMediaState(get().media, event) });

  const video = deps.createVideo();
  video.playsInline = true;
  video.preload = "auto";
  video.setAttribute("playsinline", "");
  let audio = deps.createAudio();
  let limiterOnAudio = false;

  let attached: AttachedSource | null = null;
  let candidate: SourceCandidate | null = null;
  /** Bumped on every load so late async results from an older video are dropped. */
  let generation = 0;
  let tried = new Set<string>();
  let planRefreshed = false;
  let pendingSeek: number | null = null;
  let skipped = new Set<string>();
  let reporter: ((report: ProgressReport) => void) | null = null;
  let nextHandler: (() => void) | null = null;
  let clock = createPlayClock(deps.now(), false);
  let lastReportPlayedMs: number | null = null;
  let lastProgressAt = deps.now();
  let lastProgressTime = 0;
  /** Last source failure, for the debug overlay. */
  let lastFailure = "";
  let tick: unknown = null;
  const surfaces = new Map<SlotName, HTMLElement>();
  const self = {} as PlayerEngine;

  // ---- volume -----------------------------------------------------------

  const applyVolume = () => {
    if (!attached) return;
    const { volume, muted, rate } = get();
    const limiterActive = attached.kind === "split" && limiterOnAudio;
    attached.audible.volume = volumeGainFor(volume, rate, limiterActive);
    attached.audible.muted = muted;
  };

  /**
   * Above 1× the split audio runs through a peak limiter. Web Audio taints
   * an element for good: a cross-origin source on it afterwards would play
   * silent, so the limiter only goes on same-origin audio, and a wired
   * element is replaced before it receives anything else.
   */
  const companionAudioFor = (src: string) => {
    if (limiterOnAudio && !isSameOriginMediaSrc(src, deps.appOrigin)) {
      audio.pause();
      audio = deps.createAudio();
      limiterOnAudio = false;
    }
    return audio;
  };
  const maybeAttachLimiter = () => {
    if (attached?.kind !== "split" || get().rate <= 1 || limiterOnAudio) return;
    limiterOnAudio = attachPeakLimiter(audio);
    applyVolume();
  };

  // ---- progress reporting ------------------------------------------------

  const isPlaying = () => get().media.status === "playing";
  const sampleClock = () => clock(deps.now(), isPlaying());

  const report = (reason: ReportReason) => {
    const { plan } = get();
    if (!reporter || !plan?.channelId || plan.purpose === "preview") return;
    const playedMs = sampleClock();
    if (!shouldReport({ reason, playedMs, lastReportPlayedMs })) return;
    lastReportPlayedMs = playedMs;
    const progress = historyProgress({
      positionSeconds: video.currentTime,
      durationSeconds: plan.durationSeconds ?? video.duration,
      isLive: plan.isLive,
    });
    reporter({
      videoId: plan.videoId,
      channelId: plan.channelId,
      durationWatched: playedSeconds(playedMs),
      ...progress,
      isShort: plan.purpose === "short",
      videoTitle: plan.title || undefined,
      channelName: plan.channelName ?? undefined,
    });
  };

  // ---- sources and recovery ----------------------------------------------

  const callbacks = (forGeneration: number): AdapterCallbacks => {
    const current = () => forGeneration === generation;
    return {
      onFailure: (kind, detail) => {
        if (current()) handleFailure(kind, detail);
      },
      onLevels: (levels, level) => {
        if (current()) set({ levels, level });
      },
      onAutoHeight: (autoHeight) => {
        if (current()) set({ autoHeight });
      },
      onAudioTracks: (audioTracks, audioId) => {
        if (current()) set({ audioTracks, audioId });
      },
    };
  };

  const attemptPlay = () => {
    if (!attached) return;
    dispatch({ type: "play-requested" });
    maybeAttachLimiter();
    attached.play().catch((error: unknown) => {
      const name = (error as { name?: string } | null)?.name;
      // Autoplay refused: wait for the viewer instead of failing.
      if (name === "NotAllowedError") dispatch({ type: "pause" });
    });
  };

  const attachCandidate = (
    next: SourceCandidate,
    position: number,
    autoplay: boolean,
  ) => {
    const plan = get().plan;
    if (!plan) return;
    attached?.destroy();
    generation += 1;
    candidate = next;
    pendingSeek = position > 0 ? position : null;
    lastProgressAt = deps.now();
    const kind = adapterFor(next, deps.env);
    dispatch({ type: "load" });
    set({
      candidateId: next.id,
      adapter: kind,
      levels: [],
      level: -1,
      autoHeight: null,
      failure: null,
    });
    const cbs = callbacks(generation);
    if (next.kind === "split") {
      const audioSrc =
        next.audio.find((option) => option.id === next.defaultAudioId)?.src ??
        next.audio[0]?.src ??
        "";
      attached = attachSplit(
        video,
        companionAudioFor(audioSrc),
        next,
        cbs,
        deps.timers,
      );
    } else if (kind === "hls") {
      attached = attachHls(
        video,
        next.src,
        {
          loadHls: deps.loadHls,
          appOrigin: deps.appOrigin,
          isLive: plan.isLive,
          preferredHeight: plan.preferredHeight,
        },
        cbs,
      );
    } else {
      attached = attachNative(video, next.src, cbs);
    }
    applyVolume();
    if (autoplay) attemptPlay();
  };

  const giveUp = () => {
    attached?.destroy();
    attached = null;
    dispatch({ type: "error" });
    set({ failure: "This video can't be played right now." });
  };

  const handleFailure = (kind: FailureKind, detail: string) => {
    const plan = get().plan;
    if (!plan || !candidate) return;
    const failed = candidate;
    const position = pendingSeek ?? video.currentTime;
    const resume = get().media.intent === "play";
    const decision = decideRecovery({
      usable: usableCandidates(plan.candidates, deps.env),
      current: failed,
      failure: kind,
      tried,
      planRefreshed,
      preferredHeight: plan.preferredHeight,
    });
    lastFailure = `${failed.id}: ${kind} (${detail})`;
    if (decision.type === "give-up") {
      tried.add(failed.id);
      giveUp();
      return;
    }
    if (decision.type === "switch") {
      tried.add(failed.id);
      attachCandidate(decision.candidate, position, resume);
      return;
    }
    // Fresh signed URLs for the same source; live streams also try the
    // other upstream, whose proxy often survives where the first fails.
    planRefreshed = true;
    const forGeneration = generation;
    const alternate = plan.isLive ? alternateLiveUpstream(plan.upstream) : null;
    const preferUpstream =
      alternate === "piped" || alternate === "invidious"
        ? alternate
        : undefined;
    deps
      .fetchPlan({
        videoId: plan.videoId,
        purpose: plan.purpose,
        refresh: true,
        preferUpstream,
      })
      .then((result) => {
        if (forGeneration !== generation) return;
        if (result.status !== "ok") {
          giveUp();
          return;
        }
        set({ plan: result.plan });
        const again =
          result.plan.candidates.find((c) => c.id === failed.id) ??
          selectInitialCandidate({
            candidates: result.plan.candidates,
            preferredCandidateId: result.plan.preferredCandidateId,
            preferredHeight: result.plan.preferredHeight,
            env: deps.env,
          });
        if (again) attachCandidate(again, position, resume);
        else giveUp();
      })
      .catch(() => {
        if (forGeneration === generation)
          handleFailure(kind, "plan refresh failed");
      });
  };

  // ---- captions and SponsorBlock -----------------------------------------

  const loadCaptions = (id: string | null) => {
    const plan = get().plan;
    const track = plan?.captions.find((caption) => caption.id === id) ?? null;
    if (!track) {
      set({ captionsId: null, cues: [] });
      return;
    }
    set({ captionsId: track.id, cues: [] });
    const forGeneration = generation;
    deps
      .fetchText(track.src)
      .then((text) => {
        if (forGeneration === generation && get().captionsId === track.id) {
          set({ cues: parseVtt(text) });
        }
      })
      .catch(() => {
        if (get().captionsId === track.id) set({ captionsId: null, cues: [] });
      });
  };

  const loadSegments = (plan: PlaybackPlan) => {
    if (!plan.sponsorBlock || plan.sponsorBlock.categories.length === 0) return;
    const videoId = plan.videoId;
    deps
      .fetchSegments({
        videoId,
        categories: plan.sponsorBlock.categories,
        durationSeconds: plan.durationSeconds ?? undefined,
      })
      .then((segments) => {
        if (get().plan?.videoId === videoId) set({ segments });
      })
      .catch(() => {
        /* SponsorBlock down: the video simply plays through */
      });
  };

  const checkSponsor = () => {
    const { plan, segments, scrubbing, sponsorOffer } = get();
    if (!plan?.sponsorBlock || segments.length === 0) return;
    const action = sponsorAction({
      time: video.currentTime,
      paused: video.paused,
      scrubbing,
      segments,
      prefs: plan.sponsorBlock,
      skipped,
    });
    if (action.type === "skip") {
      skipped.add(action.segment.uuid);
      video.currentTime = action.seekTo;
      set({
        lastSkip: { segment: action.segment, at: deps.now() },
        sponsorOffer: null,
        currentTime: action.seekTo,
      });
    } else if (action.type === "offer") {
      if (sponsorOffer?.segment.uuid !== action.segment.uuid) {
        set({
          sponsorOffer: { segment: action.segment, seekTo: action.seekTo },
        });
      }
    } else if (sponsorOffer) {
      set({ sponsorOffer: null });
    }
  };

  // ---- media element events -----------------------------------------------

  const updateMediaSessionPosition = () => {
    const session = deps.mediaSession;
    const duration = video.duration;
    if (!session?.setPositionState || !Number.isFinite(duration)) return;
    try {
      session.setPositionState({
        duration,
        position: Math.min(duration, video.currentTime),
        playbackRate: video.playbackRate || 1,
      });
    } catch {
      /* position briefly outside the duration while seeking */
    }
  };

  const onTimeUpdate = () => {
    const time = video.currentTime;
    if (time !== lastProgressTime) {
      lastProgressTime = time;
      lastProgressAt = deps.now();
    }
    set({ currentTime: time });
    checkSponsor();
  };
  const onMetadata = () => {
    if (pendingSeek !== null) {
      video.currentTime = pendingSeek;
      pendingSeek = null;
    }
    video.playbackRate = get().rate;
    set({
      duration: knownDuration(video.duration),
      videoSize:
        video.videoWidth > 0
          ? { width: video.videoWidth, height: video.videoHeight }
          : null,
    });
    updateMediaSessionPosition();
  };
  const onPlaying = () => {
    dispatch({ type: "playing" });
    sampleClock();
    if (!get().muted) claimAudioFocus(self);
    if (deps.mediaSession) deps.mediaSession.playbackState = "playing";
  };
  const onPause = () => {
    // Swapping sources resets the element without a real pause.
    if (video.readyState === 0) return;
    dispatch({ type: "pause" });
    sampleClock();
    report("pause");
    if (deps.mediaSession) deps.mediaSession.playbackState = "paused";
  };
  const onSeeked = () => {
    dispatch({ type: "seeked" });
    report("seeked");
    updateMediaSessionPosition();
  };
  const onEnded = () => {
    dispatch({ type: "ended" });
    sampleClock();
    report("ended");
  };
  const onProgress = () => {
    const { buffered } = video;
    const time = video.currentTime;
    let end = 0;
    for (let index = 0; index < buffered.length; index += 1) {
      if (buffered.start(index) <= time + 0.5 && buffered.end(index) >= time) {
        end = buffered.end(index);
      }
    }
    set({ bufferedEnd: end });
  };
  const onRateChange = () => {
    if (video.playbackRate !== get().rate && video.readyState > 0) {
      set({ rate: video.playbackRate });
      applyVolume();
    }
  };

  const videoListeners: [string, () => void][] = [
    ["canplay", () => dispatch({ type: "canplay" })],
    ["playing", onPlaying],
    ["pause", onPause],
    ["waiting", () => dispatch({ type: "waiting" })],
    ["seeking", () => dispatch({ type: "seeking" })],
    ["seeked", onSeeked],
    ["ended", onEnded],
    ["timeupdate", onTimeUpdate],
    ["loadedmetadata", onMetadata],
    ["durationchange", () => set({ duration: knownDuration(video.duration) })],
    ["progress", onProgress],
    ["ratechange", onRateChange],
    ["enterpictureinpicture", () => set({ pictureInPicture: true })],
    ["leavepictureinpicture", () => set({ pictureInPicture: false })],
  ];
  for (const [type, listener] of videoListeners) {
    video.addEventListener(type, listener);
  }

  // Store changes the reducer makes (play to pause, buffering) restart the clock stretch.
  const unsubscribeClock = store.subscribe((state, previous) => {
    if (state.media.status !== previous.media.status) sampleClock();
  });

  const onTick = () => {
    const { plan, media } = get();
    if (!plan || !attached) return;
    if (plan.isLive) set({ liveEdge: attached.liveEdge() });
    report("tick");
    const waiting =
      media.intent === "play" &&
      (media.status === "buffering" || media.status === "loading");
    if (waiting && deps.now() - lastProgressAt > STALL_TIMEOUT_MS) {
      lastProgressAt = deps.now();
      handleFailure("stalled", "no progress");
    }
  };

  const unsubscribeLifecycle = deps.subscribeLifecycle((event) => {
    report(event);
  });

  // ---- surfaces -------------------------------------------------------------

  const placeVideo = () => {
    const slot = SLOT_PRIORITY.find((name) => surfaces.has(name)) ?? null;
    const container = slot ? surfaces.get(slot) : deps.parking;
    if (container && video.parentNode !== container) moveInto(container, video);
    if (get().slot !== slot) set({ slot });
  };

  // ---- media session ----------------------------------------------------------

  const setMediaSessionMetadata = (plan: PlaybackPlan) => {
    const session = deps.mediaSession;
    if (!session || typeof MediaMetadata === "undefined") return;
    session.metadata = new MediaMetadata({
      title: plan.title,
      artist: plan.channelName ?? "",
      artwork: plan.poster ? [{ src: plan.poster }] : [],
    });
  };
  if (deps.mediaSession) {
    const session = deps.mediaSession;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => self.play()],
      ["pause", () => self.pause()],
      ["seekbackward", () => self.seekBy(-10)],
      ["seekforward", () => self.seekBy(10)],
      [
        "seekto",
        (details) => {
          if (typeof details.seekTime === "number") self.seek(details.seekTime);
        },
      ],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        /* action not supported by this browser */
      }
    }
  }

  // ---- public API --------------------------------------------------------------

  const clampTime = (seconds: number) => {
    const { plan } = get();
    if (plan?.isLive) {
      const edge = attached?.liveEdge() ?? seconds;
      const start = video.seekable.length > 0 ? video.seekable.start(0) : 0;
      return Math.min(edge, Math.max(start, seconds));
    }
    const duration = Number.isFinite(video.duration)
      ? video.duration
      : (plan?.durationSeconds ?? Number.POSITIVE_INFINITY);
    return Math.min(Math.max(0, duration - 0.1), Math.max(0, seconds));
  };

  const reset = () => {
    report("leave");
    attached?.destroy();
    attached = null;
    candidate = null;
    generation += 1;
    releaseAudioFocus(self);
    const { volume, muted, rate, slot } = get();
    store.setState({ ...initialState(volume, muted), rate, slot });
  };

  Object.assign(self, {
    store,
    video,
    load(plan: PlaybackPlan, options: LoadOptions = {}) {
      reset();
      tried = new Set();
      planRefreshed = false;
      skipped = new Set();
      clock = createPlayClock(deps.now(), false);
      lastReportPlayedMs = null;
      set({
        plan,
        duration: plan.isLive ? Number.POSITIVE_INFINITY : 0,
      });
      setMediaSessionMetadata(plan);
      const first = selectInitialCandidate({
        candidates: plan.candidates,
        preferredCandidateId: plan.preferredCandidateId,
        preferredHeight: plan.preferredHeight,
        env: deps.env,
        override: options.override,
      });
      if (!first) {
        dispatch({ type: "error" });
        set({ failure: "This browser can't play this video." });
        return;
      }
      if (tick === null) tick = deps.timers.setInterval(onTick, TICK_MS);
      attachCandidate(first, options.startAt ?? 0, options.autoplay ?? true);
      loadSegments(plan);
      const language = readCaptionLanguage(deps.storage);
      if (language && plan.purpose !== "preview") {
        loadCaptions(
          defaultCaptionTrack(plan.captions, [language])?.id ?? null,
        );
      }
    },
    retry() {
      const plan = get().plan;
      if (!plan) return;
      const position = video.currentTime;
      deps
        .fetchPlan({
          videoId: plan.videoId,
          purpose: plan.purpose,
          refresh: true,
        })
        .then((result) => {
          if (result.status === "ok")
            self.load(result.plan, { startAt: position });
          else set({ failure: "This video can't be played right now." });
        })
        .catch(() => set({ failure: "Couldn't reach the server. Try again." }));
    },
    unload() {
      reset();
      if (tick !== null) deps.timers.clearInterval(tick);
      tick = null;
      if (deps.mediaSession) deps.mediaSession.metadata = null;
    },
    play() {
      const { media } = get();
      if (media.status === "ended") video.currentTime = 0;
      if (media.status === "error") {
        self.retry();
        return;
      }
      attemptPlay();
    },
    pause() {
      dispatch({ type: "pause-requested" });
      video.pause();
    },
    togglePlay() {
      const { media } = get();
      if (media.intent === "play" && media.status !== "ended") self.pause();
      else self.play();
    },
    seek(seconds: number) {
      if (!attached) return;
      const target = clampTime(seconds);
      if (pendingSeek !== null) pendingSeek = target;
      else video.currentTime = target;
      set({ currentTime: target, sponsorOffer: null });
    },
    seekBy(delta: number) {
      self.seek(video.currentTime + delta);
    },
    seekToFraction(fraction: number) {
      const duration = Number.isFinite(video.duration)
        ? video.duration
        : get().plan?.durationSeconds;
      if (duration) self.seek(duration * fraction);
    },
    setScrubbing(scrubbing: boolean) {
      set({ scrubbing });
    },
    setVolume(volume: number) {
      const clamped = Math.min(1, Math.max(0, volume));
      set({ volume: clamped, muted: clamped === 0 });
      applyVolume();
      if (deps.persistVolume) {
        writePlayerMediaPrefs({ volume: clamped, muted: clamped === 0 });
      }
    },
    setMuted(muted: boolean) {
      set({ muted });
      applyVolume();
      if (!muted && isPlaying()) claimAudioFocus(self);
      if (deps.persistVolume) {
        writePlayerMediaPrefs({ volume: get().volume, muted });
      }
    },
    toggleMute() {
      const { muted, volume } = get();
      if (muted && volume === 0) self.setVolume(0.5);
      else self.setMuted(!muted);
    },
    setRate(rate: number) {
      set({ rate });
      video.playbackRate = rate;
      maybeAttachLimiter();
      applyVolume();
      updateMediaSessionPosition();
    },
    stepRate(delta: number) {
      self.setRate(nextPlaybackRate(get().rate, delta));
    },
    frameStep(direction: 1 | -1) {
      if (!video.paused) self.pause();
      self.seek(video.currentTime + frameStepSeconds(direction));
    },
    selectQuality(target: QualityTarget) {
      const plan = get().plan;
      if (!plan || !attached) return;
      if (target.type === "level") {
        attached.setLevel(target.level);
        return;
      }
      if (target.candidateId === null) {
        attached.setLevel(-1);
        return;
      }
      const next = plan.candidates.find((c) => c.id === target.candidateId);
      if (!next || next.id === candidate?.id) return;
      tried.delete(next.id);
      attachCandidate(next, video.currentTime, get().media.intent === "play");
    },
    selectAudio(id: string) {
      attached?.selectAudio(id);
    },
    selectCaptions(id: string | null) {
      const plan = get().plan;
      const track = plan?.captions.find((caption) => caption.id === id);
      writeCaptionLanguage(deps.storage, track?.languageCode ?? null);
      loadCaptions(track?.id ?? null);
    },
    toggleCaptions() {
      const { plan, captionsId } = get();
      if (!plan || plan.captions.length === 0) return;
      if (captionsId) {
        self.selectCaptions(null);
        return;
      }
      const remembered = readCaptionLanguage(deps.storage);
      const track =
        defaultCaptionTrack(plan.captions, [
          ...(remembered ? [remembered] : []),
          ...deps.languages,
        ]) ?? plan.captions[0];
      self.selectCaptions(track?.id ?? null);
    },
    skipSponsor() {
      const offer = get().sponsorOffer;
      if (!offer) return;
      skipped.add(offer.segment.uuid);
      self.seek(offer.seekTo);
    },
    undoSkip() {
      const skip = get().lastSkip;
      if (!skip) return;
      set({ lastSkip: null });
      self.seek(skip.segment.startSeconds);
    },
    dismissSkip() {
      set({ lastSkip: null });
    },
    goLive() {
      const edge = attached?.liveEdge();
      if (edge != null) self.seek(edge);
    },
    togglePictureInPicture() {
      const doc = video.ownerDocument;
      if (doc?.pictureInPictureElement === video) {
        void doc.exitPictureInPicture().catch(() => {});
      } else if (typeof video.requestPictureInPicture === "function") {
        void video.requestPictureInPicture().catch(() => {});
      }
    },
    attachSurface(slot: SlotName, element: HTMLElement) {
      surfaces.set(slot, element);
      placeVideo();
      return () => {
        if (surfaces.get(slot) !== element) return;
        surfaces.delete(slot);
        placeVideo();
      };
    },
    setReporter(next: ((report: ProgressReport) => void) | null) {
      reporter = next;
    },
    setNextHandler(handler: (() => void) | null) {
      nextHandler = handler;
      const session = deps.mediaSession;
      if (!session) return;
      try {
        session.setActionHandler(
          "nexttrack",
          handler ? () => nextHandler?.() : null,
        );
      } catch {
        /* nexttrack not supported */
      }
    },
    debug() {
      const quality =
        typeof video.getVideoPlaybackQuality === "function"
          ? video.getVideoPlaybackQuality()
          : null;
      return {
        candidate: candidate?.id ?? "-",
        status: get().media.status,
        time: video.currentTime.toFixed(2),
        buffered: get().bufferedEnd.toFixed(1),
        size: `${video.videoWidth}x${video.videoHeight}`,
        dropped: quality
          ? `${quality.droppedVideoFrames}/${quality.totalVideoFrames}`
          : "-",
        tried: [...tried].join(", ") || "-",
        lastFailure: lastFailure || "-",
        ...(attached?.debug() ?? {}),
      };
    },
    destroy() {
      self.unload();
      unsubscribeClock();
      unsubscribeLifecycle();
      for (const [type, listener] of videoListeners) {
        video.removeEventListener(type, listener);
      }
      video.remove();
    },
  } satisfies PlayerEngine);

  return self;
}
