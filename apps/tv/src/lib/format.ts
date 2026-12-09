import type { UnifiedVideo } from "@/lib/api";

/** 4:05, 1:02:09 */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 950, 1.2K, 34K, 5.6M, 1.1B */
export function formatCount(count: number | undefined): string | null {
  if (count === undefined || !Number.isFinite(count) || count < 0) return null;
  const units: [number, string][] = [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (count >= size) {
      const value = count / size;
      const text = value >= 10 ? String(Math.floor(value)) : value.toFixed(1);
      return `${text.replace(/\.0$/, "")}${suffix}`;
    }
  }
  return String(Math.floor(count));
}

/** "1 like", "1.2K likes", "3 replies" */
export function formatCountLabel(
  count: number | undefined,
  singular: string,
  plural = `${singular}s`,
): string | null {
  const compact = formatCount(count);
  if (!compact) return null;
  return `${compact} ${count === 1 ? singular : plural}`;
}

export function formatViews(count: number | undefined): string | null {
  // Upstreams send 0 when they don't know the count.
  if (!count) return null;
  return formatCountLabel(count, "view");
}

export function formatSubscribers(count: number | undefined): string | null {
  return formatCountLabel(count, "subscriber");
}

/** Playback rate as shown in Settings and the player: "Normal", "1.5×". */
export function formatSpeed(speed: number): string {
  return speed === 1 ? "Normal" : `${speed}×`;
}

const AGO_STEPS: [number, string][] = [
  [31_536_000, "year"],
  [2_592_000, "month"],
  [604_800, "week"],
  [86_400, "day"],
  [3_600, "hour"],
  [60, "minute"],
];

/** Relative time from unix seconds: "3 days ago". */
export function formatAgo(unixSeconds: number): string | null {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return null;
  const seconds = unixSeconds > 1e12 ? unixSeconds / 1000 : unixSeconds;
  const delta = Date.now() / 1000 - seconds;
  if (delta < -60) return null;
  for (const [size, unit] of AGO_STEPS) {
    if (delta >= size) {
      const n = Math.floor(delta / size);
      return `${n} ${unit}${n > 1 ? "s" : ""} ago`;
    }
  }
  return "just now";
}

/**
 * Upstreams disagree on dates: some send unix seconds, some ISO strings, some
 * "2 days ago" text, some "1700000000s". Normalize to one relative label.
 */
export function formatPublished(video: {
  publishedAt?: number;
  publishedText?: string;
}): string | null {
  // Invidious fills unknown dates with "0 seconds ago" and a matching "now"
  // timestamp; showing "just now" for those would be wrong.
  if (
    /^(?:streamed\s+)?0\s+seconds?\s+ago$/i.test(
      video.publishedText?.trim() ?? "",
    )
  ) {
    return null;
  }
  if (video.publishedAt) {
    const label = formatAgo(video.publishedAt);
    if (label) return label;
  }
  const text = video.publishedText?.trim();
  if (!text) return null;
  const unix = /^(\d{9,13})s?$/.exec(text);
  if (unix?.[1]) {
    const value = Number(unix[1]);
    return formatAgo(value > 1e12 ? value / 1000 : value);
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const ms = Date.parse(text);
    if (Number.isFinite(ms)) return formatAgo(ms / 1000);
  }
  return text;
}

/** "1.2M views • 3 days ago" */
export function videoMetaLine(video: UnifiedVideo): string {
  if (video.isLive) return "Live now";
  if (video.isUpcoming) return "Upcoming";
  return [formatViews(video.viewCount), formatPublished(video)]
    .filter(Boolean)
    .join(" • ");
}

export function initialOf(name: string | undefined): string {
  return name?.trim().charAt(0).toUpperCase() || "o";
}
