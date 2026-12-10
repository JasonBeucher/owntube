import { describe, expect, it } from "vitest";
import {
  heightBadge,
  hlsStartLevel,
  qualityOptions,
} from "@/player/core/quality";
import type { SourceCandidate } from "@/server/playback/plan.types";

const hls: SourceCandidate = { id: "hls", kind: "hls", src: "/m.m3u8" };
const muxed360: SourceCandidate = {
  id: "muxed-1",
  kind: "muxed",
  label: "360p",
  height: 360,
  src: "/360",
};
const split1080: SourceCandidate = {
  id: "split-0",
  kind: "split",
  label: "1080p60",
  height: 1080,
  video: "/1080",
  audio: [],
  defaultAudioId: "audio-0",
};
const levels = [
  { index: 0, height: 360, bitrate: 600_000 },
  { index: 1, height: 720, bitrate: 2_000_000 },
  { index: 2, height: 720, bitrate: 2_600_000 },
  { index: 3, height: 1080, bitrate: 4_500_000 },
];

describe("qualityOptions", () => {
  it("lists Auto and one entry per height on HLS", () => {
    const options = qualityOptions({
      active: hls,
      candidates: [hls, muxed360],
      hlsLevels: levels,
      hlsLevel: -1,
      autoHeight: 720,
    });
    expect(options.map((o) => [o.label, o.detail, o.selected])).toEqual([
      ["Auto", "720p", true],
      ["1080p", "HD", false],
      ["720p", "HD", false],
      ["360p", null, false],
    ]);
    expect(options[2]?.target).toEqual({ type: "level", level: 2 });
  });

  it("lists progressive sources with Auto switching back to HLS", () => {
    const options = qualityOptions({
      active: muxed360,
      candidates: [hls, muxed360, split1080],
      hlsLevels: [],
      hlsLevel: -1,
      autoHeight: null,
    });
    expect(options.map((o) => [o.label, o.selected])).toEqual([
      ["Auto", false],
      ["1080p", false],
      ["360p", true],
    ]);
    expect(options[0]?.target).toEqual({ type: "auto", candidateId: "hls" });
  });
});

describe("hlsStartLevel", () => {
  it("starts at the best level within the preference", () => {
    expect(hlsStartLevel(levels, 720)).toBe(2);
    expect(hlsStartLevel(levels, 240)).toBe(0);
    expect(hlsStartLevel(levels, null)).toBe(-1);
  });
});

describe("heightBadge", () => {
  it("marks HD and 4K", () => {
    expect(heightBadge(2160)).toBe("4K");
    expect(heightBadge(720)).toBe("HD");
    expect(heightBadge(480)).toBeNull();
  });
});
