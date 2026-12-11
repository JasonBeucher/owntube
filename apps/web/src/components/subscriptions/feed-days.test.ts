import { describe, expect, it } from "vitest";
import {
  approximateAgeLabel,
  feedDayLabel,
  groupFeedByDay,
} from "@/components/subscriptions/feed-days";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Unix seconds for a wall-clock time in the test runner's own time zone. */
const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  Math.floor(new Date(year, month - 1, day, hour, minute).getTime() / 1000);

const video = (
  videoId: string,
  patch: Partial<UnifiedVideo> = {},
): UnifiedVideo => ({ videoId, title: videoId, ...patch });

const summary = (days: ReturnType<typeof groupFeedByDay>) =>
  days.map((day) => [day.label, day.videos.map((v) => v.videoId)]);

/** Friday, December 11, 2026, 3 p.m. */
const NOW = new Date(2026, 11, 11, 15, 0);

describe("groupFeedByDay", () => {
  it("labels today, yesterday, then the date, newest day first", () => {
    const days = groupFeedByDay(
      [
        video("a", { publishedAt: at(2026, 12, 11, 10) }),
        video("b", { publishedAt: at(2026, 12, 11, 1) }),
        video("c", { publishedAt: at(2026, 12, 10, 23, 30) }),
        video("d", { publishedAt: at(2026, 12, 9) }),
        video("e", { publishedAt: at(2025, 12, 31) }),
      ],
      NOW,
    );
    expect(summary(days)).toEqual([
      ["Today", ["a", "b"]],
      ["Yesterday", ["c"]],
      ["Wednesday, December 9", ["d"]],
      ["Wednesday, December 31, 2025", ["e"]],
    ]);
    expect(days.map((day) => day.key)).toEqual([
      "2026-12-11",
      "2026-12-10",
      "2026-12-09",
      "2025-12-31",
    ]);
  });

  it("splits days at local midnight", () => {
    const justAfterMidnight = new Date(2026, 11, 11, 0, 30);
    const days = groupFeedByDay(
      [
        video("new", { publishedAt: at(2026, 12, 11, 0, 10) }),
        video("old", { publishedAt: at(2026, 12, 10, 23, 59) }),
      ],
      justAfterMidnight,
    );
    expect(summary(days)).toEqual([
      ["Today", ["new"]],
      ["Yesterday", ["old"]],
    ]);
  });

  it("finds yesterday across a month boundary", () => {
    const days = groupFeedByDay(
      [video("a", { publishedAt: at(2026, 2, 28, 20) })],
      new Date(2026, 2, 1, 9),
    );
    expect(summary(days)).toEqual([["Yesterday", ["a"]]]);
  });

  it("dates videos that only carry a relative text or a millisecond stamp", () => {
    const days = groupFeedByDay(
      [
        video("text", { publishedText: "3 days ago" }),
        video("ms", { publishedAt: at(2026, 12, 11, 9) * 1000 }),
      ],
      NOW,
    );
    expect(summary(days)).toEqual([
      ["Today", ["ms"]],
      ["Tuesday, December 8", ["text"]],
    ]);
  });

  it("puts what's still to come first and undated videos last", () => {
    const days = groupFeedByDay(
      [
        video("undated"),
        video("today", { publishedAt: at(2026, 12, 11, 8) }),
        video("premiere", { isUpcoming: true, publishedAt: at(2026, 12, 11) }),
        video("scheduled", { publishedAt: at(2026, 12, 14) }),
      ],
      NOW,
    );
    expect(summary(days)).toEqual([
      ["Upcoming", ["premiere", "scheduled"]],
      ["Today", ["today"]],
      ["Date unknown", ["undated"]],
    ]);
  });

  it("shows a video repeated across pages once, and late arrivals join their day", () => {
    const days = groupFeedByDay(
      [
        video("a", { publishedAt: at(2026, 12, 11, 10) }),
        video("b", { publishedAt: at(2026, 12, 9) }),
        video("a", { publishedAt: at(2026, 12, 11, 10) }),
        video("c", { publishedAt: at(2026, 12, 11, 9) }),
      ],
      NOW,
    );
    expect(summary(days)).toEqual([
      ["Today", ["a", "c"]],
      ["Wednesday, December 9", ["b"]],
    ]);
  });

  it("files videos dated only to the week or month under their approximate age", () => {
    const days = groupFeedByDay(
      [
        video("exact", { publishedAt: at(2026, 11, 30) }),
        video("weeks", {
          publishedAt: at(2026, 11, 26),
          publishedText: "2 weeks ago",
        }),
        video("month-a", {
          publishedAt: at(2026, 11, 10),
          publishedText: "1 month ago",
        }),
        video("older-exact", {
          publishedAt: at(2026, 11, 2),
          publishedText: "2026-11-02T08:00:00.000Z",
        }),
        // The upstream text was read weeks ago: the timestamp decides the age.
        video("month-b", {
          publishedAt: at(2026, 11, 5),
          publishedText: "il y a 3 semaines",
        }),
        video("years", {
          publishedAt: at(2024, 6, 1),
          publishedText: "2 years ago",
        }),
      ],
      NOW,
    );
    expect(summary(days)).toEqual([
      ["Monday, November 30", ["exact"]],
      ["2 weeks ago", ["weeks"]],
      ["1 month ago", ["month-a", "month-b"]],
      ["Monday, November 2", ["older-exact"]],
      ["2 years ago", ["years"]],
    ]);
    expect(days[2]?.key).toBe("about:1 month ago");
  });

  it("returns no days for an empty feed", () => {
    expect(groupFeedByDay([], NOW)).toEqual([]);
  });
});

describe("feedDayLabel", () => {
  it("adds the year only outside the current one", () => {
    expect(feedDayLabel(new Date(2026, 0, 2), NOW)).toBe("Friday, January 2");
    expect(feedDayLabel(new Date(2027, 0, 2), NOW)).toBe(
      "Saturday, January 2, 2027",
    );
  });
});

describe("approximateAgeLabel", () => {
  const nowSec = at(2026, 12, 11, 15);
  const daysAgo = (days: number) => nowSec - days * 86_400;

  it("counts weeks under a month, months under a year, then years", () => {
    expect(approximateAgeLabel(daysAgo(3), nowSec)).toBe("1 week ago");
    expect(approximateAgeLabel(daysAgo(29), nowSec)).toBe("4 weeks ago");
    expect(approximateAgeLabel(daysAgo(30), nowSec)).toBe("1 month ago");
    expect(approximateAgeLabel(daysAgo(364), nowSec)).toBe("12 months ago");
    expect(approximateAgeLabel(daysAgo(365), nowSec)).toBe("1 year ago");
    expect(approximateAgeLabel(daysAgo(800), nowSec)).toBe("2 years ago");
  });
});
