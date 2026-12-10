import { describe, expect, it } from "vitest";
import {
  createPlayClock,
  historyProgress,
  playedSeconds,
  shouldReport,
} from "@/player/core/progress";

describe("createPlayClock", () => {
  it("only counts the stretches spent playing", () => {
    const sample = createPlayClock(0, true);
    expect(sample(4_000, false)).toBe(4_000);
    expect(sample(10_000, true)).toBe(4_000);
    expect(sample(13_000, true)).toBe(7_000);
  });
});

describe("historyProgress", () => {
  it("marks a video watched at 90 %", () => {
    expect(
      historyProgress({
        positionSeconds: 540,
        durationSeconds: 600,
        isLive: false,
      }),
    ).toEqual({
      positionSeconds: 540,
      videoDurationSeconds: 600,
      completed: true,
    });
    expect(
      historyProgress({
        positionSeconds: 530,
        durationSeconds: 600,
        isLive: false,
      }).completed,
    ).toBe(false);
  });

  it("saves live streams without position or length", () => {
    expect(
      historyProgress({
        positionSeconds: 9_000,
        durationSeconds: 9_100,
        isLive: true,
      }),
    ).toEqual({
      positionSeconds: 0,
      videoDurationSeconds: 0,
      completed: false,
    });
  });

  it("clamps to what history accepts", () => {
    expect(
      historyProgress({
        positionSeconds: -3,
        durationSeconds: 1e9,
        isLive: false,
      }),
    ).toEqual({
      positionSeconds: 0,
      videoDurationSeconds: 86_400,
      completed: false,
    });
    expect(playedSeconds(12_999)).toBe(12);
  });
});

describe("shouldReport", () => {
  it("waits for five seconds of playback before the first report", () => {
    expect(
      shouldReport({
        reason: "leave",
        playedMs: 4_000,
        lastReportPlayedMs: null,
      }),
    ).toBe(false);
    expect(
      shouldReport({
        reason: "tick",
        playedMs: 5_000,
        lastReportPlayedMs: null,
      }),
    ).toBe(true);
  });

  it("reports every fifteen seconds of play on the timer", () => {
    expect(
      shouldReport({
        reason: "tick",
        playedMs: 19_000,
        lastReportPlayedMs: 5_000,
      }),
    ).toBe(false);
    expect(
      shouldReport({
        reason: "tick",
        playedMs: 20_000,
        lastReportPlayedMs: 5_000,
      }),
    ).toBe(true);
  });

  it("flushes right away on pause, seek, end and leaving", () => {
    for (const reason of [
      "pause",
      "seeked",
      "ended",
      "hidden",
      "leave",
    ] as const) {
      expect(
        shouldReport({ reason, playedMs: 6_000, lastReportPlayedMs: 5_000 }),
      ).toBe(true);
    }
  });
});
