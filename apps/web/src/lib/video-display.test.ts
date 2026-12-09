import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatPublishedLabel, formatViews } from "@/lib/video-display";

const NOW_MS = Date.UTC(2026, 9, 26, 12);
const NOW_SECONDS = NOW_MS / 1000;

describe("formatViews", () => {
  it("hides unknown counts that upstreams send as 0", () => {
    expect(formatViews(0)).toBeNull();
    expect(formatViews(undefined)).toBeNull();
    expect(formatViews(Number.NaN)).toBeNull();
  });

  it("uses the same compact steps as subscriber counts", () => {
    expect(formatViews(1)).toBe("1 view");
    expect(formatViews(1_240)).toBe("1.2K views");
    expect(formatViews(1_900_000)).toBe("1.9M views");
    expect(formatViews(42_000_000)).toBe("42M views");
    expect(formatViews(2_300_000_000)).toBe("2.3B views");
  });
});

describe("formatPublishedLabel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads seconds and milliseconds timestamps the same way", () => {
    const twoDaysAgo = NOW_SECONDS - 2 * 86_400;
    expect(formatPublishedLabel(undefined, twoDaysAgo)).toBe("2 days ago");
    expect(formatPublishedLabel(undefined, twoDaysAgo * 1000)).toBe(
      "2 days ago",
    );
  });

  it("counts weeks between a week and a month", () => {
    expect(formatPublishedLabel(undefined, NOW_SECONDS - 15 * 86_400)).toBe(
      "2 weeks ago",
    );
  });

  it("never labels future dates or the upstream placeholder as just now", () => {
    expect(formatPublishedLabel(undefined, NOW_SECONDS + 3_600)).toBeNull();
    expect(formatPublishedLabel("0 seconds ago", NOW_SECONDS)).toBeNull();
    expect(
      formatPublishedLabel("Streamed 0 seconds ago", undefined),
    ).toBeNull();
    expect(formatPublishedLabel(undefined, NOW_SECONDS - 30)).toBe("just now");
  });

  it("falls back to the upstream text when there is no timestamp", () => {
    expect(formatPublishedLabel("3 days ago", undefined)).toBe("3 days ago");
  });
});
