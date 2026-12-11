import { resumeFraction } from "@/player/core/resume";

const DAY_MS = 86_400_000;

const weekdayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const dayMonthFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
});
const dayMonthYearFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const clockFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

function startOfLocalDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/** Local calendar date, so a day runs from the viewer's midnight to midnight. */
function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The heading of a day in the history: "Today", "Yesterday", the weekday
 * within the past week, then the date, with the year once it isn't this one.
 */
export function formatHistoryDay(date: Date, now: Date): string {
  // Rounded, since a day that crosses a clock change lasts 23 or 25 hours.
  const daysAgo = Math.round(
    (startOfLocalDay(now) - startOfLocalDay(date)) / DAY_MS,
  );
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo > 1 && daysAgo < 7) return weekdayFormat.format(date);
  if (date.getFullYear() === now.getFullYear()) {
    return dayMonthFormat.format(date);
  }
  return dayMonthYearFormat.format(date);
}

/** "21:40": when a video was watched, on the viewer's clock. */
export function formatHistoryTime(date: Date): string {
  return clockFormat.format(date);
}

export type HistoryDay<T> = {
  /** The local date, `YYYY-MM-DD`. */
  key: string;
  label: string;
  rows: T[];
};

/**
 * Rows grouped under the day they were watched, in the order the rows come
 * (newest first from the API). Rows of one day stay together even when the
 * list arrives out of order.
 */
export function groupHistoryByDay<T extends { startedAt: number }>(
  rows: readonly T[],
  now: Date,
): HistoryDay<T>[] {
  const days = new Map<string, HistoryDay<T>>();
  for (const row of rows) {
    const date = new Date(row.startedAt * 1000);
    const key = localDayKey(date);
    let day = days.get(key);
    if (!day) {
      day = { key, label: formatHistoryDay(date, now), rows: [] };
      days.set(key, day);
    }
    day.rows.push(row);
  }
  return [...days.values()];
}

/** 0..1 for a history row's progress bar; finished videos fill it. */
export function historyRowProgress(row: {
  positionSeconds: number;
  videoDurationSeconds: number;
  completed: number;
}): number | null {
  return resumeFraction({
    positionSeconds: row.positionSeconds,
    videoDurationSeconds: row.videoDurationSeconds,
    completed: row.completed === 1,
  });
}
