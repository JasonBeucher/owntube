import { describe, expect, it, vi } from "vitest";
import {
  createPlayerEngine,
  type EngineDeps,
  type ProgressReport,
} from "@/player/engine/create-player-engine";
import type {
  PlaybackPlan,
  PlaybackPlanResult,
} from "@/server/playback/plan.types";
import { FakeMedia, fakeContainer, fakeTimers } from "@/test/fake-media";

function plan(over: Partial<PlaybackPlan> = {}): PlaybackPlan {
  return {
    videoId: "abcdefghijk",
    purpose: "watch",
    title: "Day 42: the stove finally draws",
    channelId: "UC1",
    channelName: "North Lot",
    poster: null,
    durationSeconds: 600,
    isLive: false,
    upstream: "invidious",
    candidates: [
      { id: "muxed-0", kind: "muxed", label: "720p", height: 720, src: "/720" },
      { id: "muxed-1", kind: "muxed", label: "360p", height: 360, src: "/360" },
    ],
    preferredCandidateId: "muxed-0",
    preferredHeight: 720,
    resume: null,
    sponsorBlock: null,
    chapters: [],
    storyboard: null,
    captions: [],
    ...over,
  };
}

/** Lets pending promise callbacks run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(over: Partial<EngineDeps> = {}) {
  let now = 0;
  const clock = fakeTimers();
  const video = new FakeMedia();
  const audio = new FakeMedia();
  const parking = fakeContainer("parking");
  const reports: ProgressReport[] = [];
  const fetchPlan = vi.fn(
    async (): Promise<PlaybackPlanResult> => ({ status: "ok", plan: plan() }),
  );
  const engine = createPlayerEngine({
    createVideo: () => video as unknown as HTMLVideoElement,
    createAudio: () => audio as unknown as HTMLAudioElement,
    parking: parking as unknown as HTMLElement,
    env: { supportsMse: true, nativeHls: false, isIos: false },
    appOrigin: "https://owntube.test",
    loadHls: () => Promise.reject(new Error("no hls.js in tests")),
    fetchPlan,
    fetchSegments: async () => [],
    fetchText: async () => "",
    now: () => now,
    timers: clock.timers,
    storage: null,
    languages: ["en"],
    mediaSession: null,
    persistVolume: false,
    subscribeLifecycle: () => () => {},
    ...over,
  });
  engine.setReporter((report) => reports.push(report));
  return {
    engine,
    video,
    audio,
    parking,
    reports,
    fetchPlan,
    clock,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("createPlayerEngine", () => {
  it("starts the preferred source and reports playing", () => {
    const { engine, video } = setup();
    engine.load(plan());
    expect(video.src).toBe("/720");
    expect(engine.store.getState().media.status).toBe("loading");
    video.ready(600);
    video.emit("playing");
    expect(engine.store.getState().media.status).toBe("playing");
    expect(engine.store.getState().duration).toBe(600);
  });

  it("resumes at the start position once metadata is known", () => {
    const { engine, video } = setup();
    engine.load(plan(), { startAt: 312 });
    expect(video.currentTime).toBe(0);
    video.ready(600);
    expect(video.currentTime).toBe(312);
  });

  it("waits paused when autoplay is refused", async () => {
    const { engine, video } = setup();
    video.playResult = "reject";
    engine.load(plan());
    await flush();
    video.ready(600);
    expect(engine.store.getState().media).toMatchObject({
      status: "paused",
      intent: "pause",
    });
  });

  it("reports history after five seconds of play and again on pause", () => {
    const { engine, video, reports, clock, advance } = setup();
    engine.load(plan());
    video.ready(600);
    video.emit("playing");
    advance(4_000);
    clock.runIntervals();
    expect(reports).toHaveLength(0);
    advance(2_000);
    video.currentTime = 6;
    clock.runIntervals();
    expect(reports).toEqual([
      {
        videoId: "abcdefghijk",
        channelId: "UC1",
        durationWatched: 6,
        positionSeconds: 6,
        videoDurationSeconds: 600,
        completed: false,
        isShort: false,
        videoTitle: "Day 42: the stove finally draws",
        channelName: "North Lot",
      },
    ]);
    advance(3_000);
    video.currentTime = 9;
    video.pause();
    expect(reports.at(-1)).toMatchObject({
      positionSeconds: 9,
      durationWatched: 9,
    });
  });

  it("skips a sponsor segment once and offers it afterwards", async () => {
    const { engine, video } = setup({
      fetchSegments: async () => [
        { uuid: "s1", category: "sponsor", startSeconds: 60, endSeconds: 90 },
      ],
    });
    engine.load(
      plan({
        sponsorBlock: {
          enabled: true,
          autoSkip: true,
          categories: ["sponsor"],
        },
      }),
    );
    await flush();
    video.ready(600);
    video.emit("playing");
    video.currentTime = 61;
    video.emit("timeupdate");
    expect(video.currentTime).toBeCloseTo(90.05);
    expect(engine.store.getState().lastSkip?.segment.uuid).toBe("s1");

    engine.undoSkip();
    expect(video.currentTime).toBe(60);
    video.emit("timeupdate");
    expect(engine.store.getState().sponsorOffer?.segment.uuid).toBe("s1");
    expect(video.currentTime).toBe(60);
  });

  it("refreshes the plan after a network error, then falls back to another source", async () => {
    const { engine, video, fetchPlan } = setup();
    engine.load(plan());
    video.ready(600);
    video.fail(4);
    await flush();
    expect(fetchPlan).toHaveBeenCalledWith({
      videoId: "abcdefghijk",
      purpose: "watch",
      refresh: true,
      preferUpstream: undefined,
    });
    expect(video.src).toBe("/720");

    video.fail(4);
    expect(video.src).toBe("/360");
    expect(engine.store.getState().candidateId).toBe("muxed-1");

    video.fail(3);
    expect(engine.store.getState().failure).toMatch(/can't be played/);
    expect(engine.store.getState().media.status).toBe("error");
  });

  it("moves the video to the highest-priority surface and parks it otherwise", () => {
    const { engine, video, parking } = setup();
    const mini = fakeContainer("mini");
    const watch = fakeContainer("watch");
    const releaseMini = engine.attachSurface(
      "mini",
      mini as unknown as HTMLElement,
    );
    expect(video.parentNode).toBe(mini);
    const releaseWatch = engine.attachSurface(
      "watch",
      watch as unknown as HTMLElement,
    );
    expect(video.parentNode).toBe(watch);
    expect(engine.store.getState().slot).toBe("watch");
    releaseWatch();
    expect(video.parentNode).toBe(mini);
    releaseMini();
    expect(video.parentNode).toBe(parking);
    expect(engine.store.getState().slot).toBeNull();
  });

  it("keeps only one player audible", () => {
    const first = setup();
    const second = setup();
    first.engine.setMuted(false);
    second.engine.setMuted(false);
    first.engine.load(plan());
    second.engine.load(plan());
    first.video.ready(600);
    second.video.ready(600);
    first.video.emit("playing");
    expect(first.video.paused).toBe(false);
    second.video.emit("playing");
    expect(first.video.paused).toBe(true);
  });

  const splitPlan = () =>
    plan({
      candidates: [
        {
          id: "split-0",
          kind: "split",
          label: "1080p",
          height: 1080,
          video: "/v1080",
          audio: [
            { id: "audio-0", label: "English", src: "/en" },
            { id: "audio-1", label: "French", src: "/fr" },
          ],
          defaultAudioId: "audio-1",
        },
      ],
      preferredCandidateId: "split-0",
    });

  it("plays a split pair with the audio following the video", async () => {
    const { engine, video, audio } = setup();
    engine.load(splitPlan());
    expect(video.src).toBe("/v1080");
    expect(video.muted).toBe(true);
    expect(audio.src).toBe("/fr");
    expect(engine.store.getState().audioTracks).toHaveLength(2);
    await flush();
    // The audio is unlocked by play() but waits for the first frame.
    expect(audio.paused).toBe(true);
    video.ready(600);
    audio.readyState = 4;
    video.emit("playing");
    expect(audio.paused).toBe(false);

    engine.selectAudio("audio-0");
    expect(audio.src).toBe("/en");
    expect(engine.store.getState().audioId).toBe("audio-0");
  });

  it("stops an audible split pair whose sound is refused instead of playing it silent", async () => {
    const { engine, video, audio } = setup();
    engine.setMuted(false);
    audio.playResult = "reject";
    engine.load(splitPlan());
    await flush();
    expect(video.paused).toBe(true);
    expect(engine.store.getState().media.intent).toBe("pause");

    // The viewer's click unlocks the sound and starts both.
    audio.playResult = "resolve";
    engine.play();
    await flush();
    expect(video.paused).toBe(false);
    expect(engine.store.getState().media.intent).toBe("play");
  });

  it("plays a muted split pair even when the browser refuses its audio", async () => {
    const { engine, video, audio } = setup();
    audio.playResult = "reject";
    engine.load(splitPlan());
    await flush();
    expect(video.paused).toBe(false);
    expect(engine.store.getState().media.intent).toBe("play");

    // Once the viewer turns the sound on, the audio joins the picture.
    video.ready(600);
    audio.readyState = 4;
    video.emit("playing");
    audio.playResult = "resolve";
    engine.setMuted(false);
    audio.emit("volumechange");
    expect(audio.paused).toBe(false);
  });
});
