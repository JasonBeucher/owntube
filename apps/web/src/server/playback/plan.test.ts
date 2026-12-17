import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPlaybackPlan, type PlanContext } from "@/server/playback/plan";
import type { PlaybackPlan } from "@/server/playback/plan.types";
import type { VideoDetail } from "@/server/services/proxy.types";

function detail(over: Partial<VideoDetail>): VideoDetail {
  return {
    videoId: "abcdefghijk",
    title: "Day 42: the stove finally draws",
    channelId: "UC123",
    channelName: "North Lot",
    durationSeconds: 2040,
    audioSources: [],
    videoSources: [],
    sourceUsed: "invidious",
    ...over,
  };
}

const context: PlanContext = {
  purpose: "watch",
  appOrigin: "",
  requestHost: "",
  defaultQuality: "1080p",
  sponsorBlock: { enabled: true, autoSkip: true, categories: ["sponsor"] },
  resume: {
    positionSeconds: 668,
    videoDurationSeconds: 2040,
    completed: false,
  },
};

function okPlan(result: ReturnType<typeof buildPlaybackPlan>): PlaybackPlan {
  if (result.status !== "ok")
    throw new Error(`expected a plan, got ${result.status}`);
  return result.plan;
}

const progressiveSources = [
  { url: "https://g.example/1080.mp4", quality: "1080p" },
  { url: "https://g.example/720.mp4", quality: "720p" },
  { url: "https://g.example/360.mp4", quality: "360p" },
];

describe("buildPlaybackPlan", () => {
  it("starts on HLS and keeps the progressive rungs as fallbacks", () => {
    const plan = okPlan(
      buildPlaybackPlan(
        detail({
          hlsUrl: "https://h.example/master.m3u8",
          videoSources: progressiveSources,
        }),
        context,
      ),
    );
    expect(plan.preferredCandidateId).toBe("hls");
    expect(plan.candidates.map((c) => c.kind)).toEqual([
      "hls",
      "muxed",
      "muxed",
      "muxed",
    ]);
  });

  it("picks the progressive rung matching the viewer's default quality", () => {
    const plan = okPlan(
      buildPlaybackPlan(detail({ videoSources: progressiveSources }), {
        ...context,
        defaultQuality: "720p",
      }),
    );
    const preferred = plan.candidates.find(
      (c) => c.id === plan.preferredCandidateId,
    );
    expect(preferred?.kind).toBe("muxed");
    if (preferred?.kind === "muxed") expect(preferred.height).toBe(720);
  });

  it("carries the resume point, SponsorBlock and chapters for a regular video", () => {
    const plan = okPlan(
      buildPlaybackPlan(
        detail({
          videoSources: progressiveSources,
          chapters: [{ startSeconds: 0, title: "Intro" }],
        }),
        context,
      ),
    );
    expect(plan.resume?.positionSeconds).toBe(668);
    expect(plan.sponsorBlock?.categories).toEqual(["sponsor"]);
    expect(plan.chapters).toHaveLength(1);
  });

  it("leaves resume, SponsorBlock and chapters out of Shorts", () => {
    const plan = okPlan(
      buildPlaybackPlan(
        detail({
          videoSources: progressiveSources,
          chapters: [{ startSeconds: 0, title: "Intro" }],
        }),
        { ...context, purpose: "short" },
      ),
    );
    expect(plan.resume).toBeNull();
    expect(plan.sponsorBlock).toBeNull();
    expect(plan.chapters).toEqual([]);
  });

  it("gives live streams no duration, resume or SponsorBlock", () => {
    const plan = okPlan(
      buildPlaybackPlan(
        detail({ isLive: true, hlsUrl: "https://h.example/live.m3u8" }),
        context,
      ),
    );
    expect(plan.isLive).toBe(true);
    expect(plan.durationSeconds).toBeNull();
    expect(plan.resume).toBeNull();
    expect(plan.sponsorBlock).toBeNull();
    expect(plan.candidates).toEqual([
      { id: "hls", kind: "hls", src: "https://h.example/live.m3u8" },
    ]);
  });

  it("drops SponsorBlock when the viewer turned it off", () => {
    const plan = okPlan(
      buildPlaybackPlan(detail({ videoSources: progressiveSources }), {
        ...context,
        sponsorBlock: { enabled: false, autoSkip: true, categories: [] },
      }),
    );
    expect(plan.sponsorBlock).toBeNull();
  });

  it("pairs split video with every audio language and the original as default", () => {
    const plan = okPlan(
      buildPlaybackPlan(
        detail({
          sourceUsed: "invidious",
          videoSources: [
            {
              url: "https://g.example/1080v.mp4",
              quality: "1080p",
              videoOnly: true,
              mimeType: "video/mp4",
            },
          ],
          audioSources: [
            {
              url: "https://g.example/aud-en.m4a",
              mimeType: "audio/mp4",
              language: "en",
              audioTrackDisplayName: "English (original)",
            },
            {
              url: "https://g.example/aud-fr.m4a",
              mimeType: "audio/mp4",
              language: "fr",
              audioTrackDisplayName: "French",
            },
          ],
        }),
        context,
      ),
    );
    const split = plan.candidates.find((c) => c.kind === "split");
    expect(split?.kind).toBe("split");
    if (split?.kind === "split") {
      expect(split.audio).toHaveLength(2);
      expect(split.audio.some((a) => a.id === split.defaultAudioId)).toBe(true);
    }
  });

  it("reports DASH-only videos as unsupported", () => {
    const result = buildPlaybackPlan(
      detail({ dashUrl: "https://h.example/manifest.mpd" }),
      context,
    );
    expect(result).toMatchObject({ status: "unsupported", dashOnly: true });
  });

  it("offers a single muted-friendly source for card previews", () => {
    const plan = okPlan(
      buildPlaybackPlan(detail({ videoSources: progressiveSources }), {
        ...context,
        purpose: "preview",
      }),
    );
    expect(plan.candidates).toHaveLength(1);
    expect(plan.captions).toEqual([]);
    expect(plan.resume).toBeNull();
  });

  it("previews a live stream from its HLS manifest only", () => {
    const preview = { ...context, purpose: "preview" as const };
    const plan = okPlan(
      buildPlaybackPlan(
        detail({ isLive: true, hlsUrl: "https://h.example/live.m3u8" }),
        preview,
      ),
    );
    expect(plan.candidates.map((c) => c.kind)).toEqual(["hls"]);
    expect(
      buildPlaybackPlan(
        detail({ isLive: true, videoSources: progressiveSources }),
        preview,
      ).status,
    ).toBe("unsupported");
  });
});

describe("buildPlaybackPlan, HLS written over the files", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const ranges = {
    initRange: { start: 0, end: 739 },
    indexRange: { start: 740, end: 1119 },
  };
  const file = (itag: number) =>
    `https://rr1---sn-a.googlevideo.com/videoplayback?itag=${itag}`;
  const fragmented = (over: Partial<VideoDetail> = {}) =>
    detail({
      videoSources: [
        {
          url: file(137),
          quality: "1080p",
          mimeType: 'video/mp4; codecs="avc1.640028"',
          videoOnly: true,
          bitrate: 3_900_000,
          ...ranges,
        },
        {
          url: file(136),
          quality: "720p",
          mimeType: 'video/mp4; codecs="avc1.4D401F"',
          videoOnly: true,
          bitrate: 1_900_000,
          ...ranges,
        },
      ],
      audioSources: [
        {
          url: file(140),
          mimeType: 'audio/mp4; codecs="mp4a.40.2"',
          bitrate: 130_000,
          ...ranges,
        },
      ],
      ...over,
    });
  const served: PlanContext = {
    ...context,
    appOrigin: "https://tube.example",
    requestHost: "tube.example",
  };

  it("adds it as a fallback after the progressive rungs", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    const plan = okPlan(buildPlaybackPlan(fragmented(), served));
    expect(plan.candidates.map((candidate) => candidate.kind)).toEqual([
      "split",
      "split",
      "hls",
    ]);
    expect(plan.candidates.at(-1)).toEqual({
      id: "hls",
      kind: "hls",
      src: "https://tube.example/file-hls?v=abcdefghijk&max=1080",
    });
    expect(plan.preferredCandidateId).toBe("split-0");
  });

  it("offers it for Shorts too, up to the viewer's height", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    const plan = okPlan(
      buildPlaybackPlan(fragmented(), {
        ...served,
        purpose: "short",
        defaultQuality: "720p",
      }),
    );
    expect(plan.candidates.at(-1)).toMatchObject({
      kind: "hls",
      src: "https://tube.example/file-hls?v=abcdefghijk&max=720",
    });
  });

  it("leaves upstream's own manifest alone", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    const plan = okPlan(
      buildPlaybackPlan(
        fragmented({ hlsUrl: "https://h.example/master.m3u8" }),
        served,
      ),
    );
    const hls = plan.candidates.filter((candidate) => candidate.kind === "hls");
    expect(hls).toHaveLength(1);
    expect(hls[0]?.src).not.toContain("/file-hls");
  });

  it("adds none when the files are not read through the app", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "");
    const plan = okPlan(buildPlaybackPlan(fragmented(), served));
    expect(plan.candidates.map((candidate) => candidate.kind)).toEqual([
      "split",
      "split",
    ]);
  });

  it("adds none when upstream does not tell where the fragments are", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    const plain = fragmented();
    const plan = okPlan(
      buildPlaybackPlan(
        {
          ...plain,
          videoSources: plain.videoSources.map((source) => ({
            ...source,
            indexRange: undefined,
          })),
        },
        served,
      ),
    );
    expect(plan.candidates.some((candidate) => candidate.kind === "hls")).toBe(
      false,
    );
  });
});
