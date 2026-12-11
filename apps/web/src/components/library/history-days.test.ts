import { describe, expect, it } from "vitest";
import {
  formatHistoryDay,
  formatHistoryTime,
  groupHistoryByDay,
  historyRowProgress,
} from "@/components/library/history-days";

/** Unix seconds of a local wall-clock time, whatever the test machine's zone. */
function at(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
): number {
  return Math.floor(
    new Date(year, month - 1, day, hour, minute).getTime() / 1000,
  );
}

const NOW = new Date(2026, 11, 11, 15, 30);

describe("formatHistoryDay", () => {
  it("names today and yesterday", () => {
    expect(formatHistoryDay(new Date(2026, 11, 11, 0, 5), NOW)).toBe("Today");
    expect(formatHistoryDay(new Date(2026, 11, 10, 23, 59), NOW)).toBe(
      "Yesterday",
    );
  });

  it("uses the weekday within the past week", () => {
    expect(formatHistoryDay(new Date(2026, 11, 8), NOW)).toBe("Tuesday");
    expect(formatHistoryDay(new Date(2026, 11, 5), NOW)).toBe("Saturday");
  });

  it("uses the date from a week back, with the year only for other years", () => {
    expect(formatHistoryDay(new Date(2026, 11, 4), NOW)).toBe("4 December");
    expect(formatHistoryDay(new Date(2025, 11, 24), NOW)).toBe(
      "24 December 2025",
    );
  });

  it("counts calendar days across a clock change", () => {
    const afterChange = new Date(2026, 2, 30, 0, 30);
    expect(formatHistoryDay(new Date(2026, 2, 29, 23, 30), afterChange)).toBe(
      "Yesterday",
    );
  });

  it("dates a watch in the future rather than calling it today", () => {
    expect(formatHistoryDay(new Date(2026, 11, 14), NOW)).toBe("14 December");
  });
});

describe("formatHistoryTime", () => {
  it("is a 24-hour clock", () => {
    expect(formatHistoryTime(new Date(2026, 11, 11, 21, 40))).toBe("21:40");
    expect(formatHistoryTime(new Date(2026, 11, 11, 8, 5))).toBe("08:05");
  });
});

describe("groupHistoryByDay", () => {
  it("groups rows under their local day, newest day first", () => {
    const rows = [
      { id: 1, startedAt: at(2026, 12, 11, 21, 40) },
      { id: 2, startedAt: at(2026, 12, 11, 8, 12) },
      { id: 3, startedAt: at(2026, 12, 10, 22, 30) },
      { id: 4, startedAt: at(2026, 11, 2, 19, 15) },
    ];
    const days = groupHistoryByDay(rows, NOW);
    expect(days.map((day) => day.label)).toEqual([
      "Today",
      "Yesterday",
      "2 November",
    ]);
    expect(days.map((day) => day.key)).toEqual([
      "2026-12-11",
      "2026-12-10",
      "2026-11-02",
    ]);
    expect(days[0]?.rows.map((row) => row.id)).toEqual([1, 2]);
  });

  it("keeps a day together when its rows arrive apart", () => {
    const rows = [
      { id: 1, startedAt: at(2026, 12, 11, 9) },
      { id: 2, startedAt: at(2026, 12, 10, 9) },
      { id: 3, startedAt: at(2026, 12, 11, 8) },
    ];
    const days = groupHistoryByDay(rows, NOW);
    expect(days).toHaveLength(2);
    expect(days[0]?.rows.map((row) => row.id)).toEqual([1, 3]);
  });

  it("returns no days for no rows", () => {
    expect(groupHistoryByDay([], NOW)).toEqual([]);
  });
});

describe("historyRowProgress", () => {
  it("fills the bar for a finished video", () => {
    expect(
      historyRowProgress({
        positionSeconds: 0,
        videoDurationSeconds: 0,
        completed: 1,
      }),
    ).toBe(1);
  });

  it("is the share watched when the length is known", () => {
    expect(
      historyRowProgress({
        positionSeconds: 300,
        videoDurationSeconds: 1200,
        completed: 0,
      }),
    ).toBe(0.25);
  });

  it("draws nothing when the length is unknown", () => {
    expect(
      historyRowProgress({
        positionSeconds: 300,
        videoDurationSeconds: 0,
        completed: 0,
      }),
    ).toBeNull();
  });
});
