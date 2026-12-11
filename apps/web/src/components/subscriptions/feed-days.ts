import { publishedSortKey } from "@/lib/published-sort-key";
import type { UnifiedVideo } from "@/server/services/proxy.types";

export type FeedDay<T> = {
  /**
   * `upcoming`, `undated`, the local date as `YYYY-MM-DD`, or `about:` and
   * the label for videos only dated to the week, month or year.
   */
  key: string;
  label: string;
  videos: T[];
};

const UPCOMING_KEY = "upcoming";
const UNDATED_KEY = "undated";

const DAY_SECONDS = 86_400;

const dateWithWeekday = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
});
const dateWithYear = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

/**
 * An upstream date given as "3 weeks ago" or "il y a 2 mois": the server turns
 * it into a timestamp, but the real day could be weeks away from it.
 */
const COARSE_RELATIVE_DATE =
  /\b(?:weeks?|months?|years?|semaines?|mois|ans?|années?)\b/i;

function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** "Today", "Yesterday", then "Monday, December 7", with the year when it isn't this one. */
export function feedDayLabel(date: Date, now: Date): string {
  const key = localDayKey(date);
  if (key === localDayKey(now)) return "Today";
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );
  if (key === localDayKey(yesterday)) return "Yesterday";
  return date.getFullYear() === now.getFullYear()
    ? dateWithWeekday.format(date)
    : dateWithYear.format(date);
}

/** "2 weeks ago", "1 month ago", "3 years ago", in the cards' own steps. */
export function approximateAgeLabel(published: number, nowSec: number): string {
  const days = Math.max(0, Math.floor((nowSec - published) / DAY_SECONDS));
  const [count, unit] =
    days < 30
      ? [Math.max(1, Math.floor(days / 7)), "week"]
      : days < 365
        ? [Math.floor(days / 30), "month"]
        : [Math.floor(days / 365), "year"];
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

type Group<T> = FeedDay<T> & { latest: number };

/**
 * Splits the feed into days of the viewer's calendar, newest first. Premieres
 * and streams still to come lead under "Upcoming"; videos without a usable
 * date close the list. A video only dated to the week or month goes under its
 * approximate age instead of a day it may not belong to. A video repeated
 * across pages appears once, and each group keeps the feed's own order.
 */
export function groupFeedByDay<T extends UnifiedVideo>(
  videos: readonly T[],
  now: Date,
): FeedDay<T>[] {
  const nowSec = Math.floor(now.getTime() / 1000);
  const seen = new Set<string>();
  const groups = new Map<string, Group<T>>();

  for (const video of videos) {
    if (seen.has(video.videoId)) continue;
    seen.add(video.videoId);

    const published = publishedSortKey(video, nowSec);
    let key: string;
    let label: string;
    if (video.isUpcoming || published > nowSec) {
      key = UPCOMING_KEY;
      label = "Upcoming";
    } else if (published <= 0) {
      key = UNDATED_KEY;
      label = "Date unknown";
    } else if (COARSE_RELATIVE_DATE.test(video.publishedText ?? "")) {
      label = approximateAgeLabel(published, nowSec);
      key = `about:${label}`;
    } else {
      const date = new Date(published * 1000);
      key = localDayKey(date);
      label = feedDayLabel(date, now);
    }

    const group = groups.get(key);
    if (group) {
      group.videos.push(video);
      group.latest = Math.max(group.latest, published);
    } else {
      groups.set(key, { key, label, videos: [video], latest: published });
    }
  }

  return [...groups.values()]
    .sort((a, b) => groupRank(b) - groupRank(a))
    .map(({ key, label, videos }) => ({ key, label, videos }));
}

/** Upcoming above everything, undated below, the rest by their newest video. */
function groupRank(group: Group<unknown>): number {
  if (group.key === UPCOMING_KEY) return Number.POSITIVE_INFINITY;
  if (group.key === UNDATED_KEY) return Number.NEGATIVE_INFINITY;
  return group.latest;
}
