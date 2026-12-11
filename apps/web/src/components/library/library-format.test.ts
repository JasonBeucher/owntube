import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatSavedAt,
  formatUpdatedAt,
  formatVideoCount,
  linkableChannelId,
  playlistHref,
} from "@/components/library/library-format";

describe("formatVideoCount", () => {
  it("agrees in number and groups thousands", () => {
    expect(formatVideoCount(0)).toBe("0 videos");
    expect(formatVideoCount(1)).toBe("1 video");
    expect(formatVideoCount(1234)).toBe("1,234 videos");
  });
});

describe("saved and updated labels", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const threeDaysAgo = Date.parse("2026-12-08T12:00:00Z") / 1000;

  it("says when a video was saved", () => {
    expect(formatSavedAt(threeDaysAgo)).toBe("Saved 3 days ago");
  });

  it("says when a playlist last changed", () => {
    expect(formatUpdatedAt(threeDaysAgo)).toBe("Updated 3 days ago");
  });

  it("says nothing for a missing time", () => {
    expect(formatSavedAt(0)).toBeNull();
  });
});

describe("linkableChannelId", () => {
  it("drops the placeholder of Takeout imports", () => {
    expect(linkableChannelId("unknown")).toBeNull();
    expect(linkableChannelId(null)).toBeNull();
    expect(linkableChannelId("UCabcdefghijklmnopqrstuv")).toBe(
      "UCabcdefghijklmnopqrstuv",
    );
  });
});

describe("playlistHref", () => {
  it("points under My owntube", () => {
    expect(playlistHref(42)).toBe("/library/playlists/42");
  });
});
