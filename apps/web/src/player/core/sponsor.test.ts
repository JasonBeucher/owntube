import { describe, expect, it } from "vitest";
import type { SponsorBlockSegment } from "@/lib/sponsorblock";
import {
  sponsorAction,
  sponsorLabel,
  sponsorMarkers,
} from "@/player/core/sponsor";

const segments: SponsorBlockSegment[] = [
  { uuid: "a", category: "sponsor", startSeconds: 60, endSeconds: 90 },
  { uuid: "b", category: "filler", startSeconds: 200, endSeconds: 260 },
];
const prefs = { enabled: true, autoSkip: true, categories: [] };

function at(
  time: number,
  over: Partial<Parameters<typeof sponsorAction>[0]> = {},
) {
  return sponsorAction({
    time,
    paused: false,
    scrubbing: false,
    segments,
    prefs,
    skipped: new Set(),
    ...over,
  });
}

describe("sponsorAction", () => {
  it("skips a segment the first time playback enters it", () => {
    expect(at(61)).toMatchObject({
      type: "skip",
      segment: { uuid: "a" },
      seekTo: 90.05,
    });
  });

  it("only offers the skip once the segment was skipped before", () => {
    expect(at(61, { skipped: new Set(["a"]) }).type).toBe("offer");
  });

  it("offers instead of skipping when auto-skip is off or paused", () => {
    expect(at(61, { prefs: { ...prefs, autoSkip: false } }).type).toBe("offer");
    expect(at(61, { paused: true }).type).toBe("offer");
  });

  it("stays out of the way outside segments, while scrubbing or when disabled", () => {
    expect(at(30).type).toBe("none");
    expect(at(61, { scrubbing: true }).type).toBe("none");
    expect(at(61, { prefs: { ...prefs, enabled: false } }).type).toBe("none");
  });
});

describe("sponsorLabel", () => {
  it("drops the qualifier from category labels", () => {
    expect(sponsorLabel(segments[1] as SponsorBlockSegment)).toBe("Filler");
  });
});

describe("sponsorMarkers", () => {
  it("places segments along the progress bar", () => {
    const markers = sponsorMarkers(segments, 300);
    expect(markers.map((m) => [m.uuid, m.category])).toEqual([
      ["a", "sponsor"],
      ["b", "filler"],
    ]);
    expect(markers[0]?.start).toBeCloseTo(0.2);
    expect(markers[0]?.width).toBeCloseTo(0.1);
    expect(markers[1]?.start).toBeCloseTo(2 / 3);
    expect(markers[1]?.width).toBeCloseTo(0.2);
  });

  it("clips segments past the end and waits for a known length", () => {
    expect(sponsorMarkers(segments, 230)[1]?.width).toBeCloseTo(30 / 230);
    expect(sponsorMarkers(segments, 0)).toEqual([]);
  });
});
