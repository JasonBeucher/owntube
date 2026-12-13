import { describe, expect, it } from "vitest";
import {
  describeLlmUsage,
  describeRunSummary,
  describeRunTrigger,
  describeThemeBuild,
  describeThemeChannels,
  describeVideoSort,
  formatElapsed,
} from "@/components/themes/theme-labels";

describe("describeThemeBuild", () => {
  it("says nothing when idle", () => {
    expect(
      describeThemeBuild({ state: "idle", phase: null, done: 0, total: 0 }),
    ).toBeNull();
  });

  it("shows the phase and its progress", () => {
    expect(
      describeThemeBuild({
        state: "running",
        phase: "classify",
        done: 40,
        total: 268,
      }),
    ).toBe("Sorting your channels: 40 of 268");
    expect(
      describeThemeBuild({
        state: "running",
        phase: "taxonomy",
        done: 0,
        total: 1,
      }),
    ).toBe("Finding your themes…");
  });

  it("explains a pause after an outage", () => {
    expect(
      describeThemeBuild({ state: "paused", phase: null, done: 0, total: 0 }),
    ).toContain("didn't answer");
  });
});

describe("describeVideoSort", () => {
  it("says nothing when idle", () => {
    expect(describeVideoSort({ running: false, done: 0, total: 0 })).toBeNull();
  });

  it("shows the progress once the count is known", () => {
    expect(describeVideoSort({ running: true, done: 0, total: 0 })).toBe(
      "Sorting new videos…",
    );
    expect(describeVideoSort({ running: true, done: 60, total: 412 })).toBe(
      "Sorting new videos: 60 of 412",
    );
  });
});

describe("describeThemeChannels", () => {
  it("counts main and second-theme channels", () => {
    expect(describeThemeChannels(1, 0)).toBe("1 channel");
    expect(describeThemeChannels(12, 3)).toBe("12 channels · 3 more in part");
  });
});

describe("pass labels", () => {
  it("sums up each kind of pass", () => {
    expect(
      describeRunSummary("videos", {
        sorted: 600,
        remaining: 2794,
        skipped: 3,
      }),
    ).toBe("Sorted 600 videos · 2,794 left · 3 without an answer");
    expect(
      describeRunSummary("channels", {
        classified: 12,
        reclassified: 3,
        themesAdded: 1,
      }),
    ).toBe("1 new theme · Sorted 12 channels · 3 sorted again");
    expect(describeRunSummary("discovery", { searches: 1 })).toBe("1 search");
  });

  it("formats durations and the LLM's cost", () => {
    expect(formatElapsed(45)).toBe("45 s");
    expect(formatElapsed(540)).toBe("9 min");
    expect(formatElapsed(3900)).toBe("1 h 5 min");
    expect(
      describeLlmUsage({
        calls: 20,
        durationMs: 560_000,
        promptTokens: 40_000,
        completionTokens: 9_230,
      }),
    ).toBe("20 requests · 28 s each · 49,230 tokens");
    expect(
      describeLlmUsage({
        calls: 0,
        durationMs: 0,
        promptTokens: 0,
        completionTokens: 0,
      }),
    ).toBeNull();
  });

  it("names what started a pass", () => {
    expect(describeRunTrigger("continued")).toBe("Continues the previous pass");
    expect(describeRunTrigger("unknown")).toBe("Started in the background");
  });
});
