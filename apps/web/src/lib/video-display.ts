export function formatViews(n: number | undefined) {
  // Upstreams send 0 when they don't know the count (lives, trending rows).
  if (!n || n < 0) return null;
  const compact = formatCompactCount(n);
  if (!compact) return null;
  return `${compact} ${n === 1 ? "view" : "views"}`;
}

export function formatSubscribersLabel(
  count: number | undefined,
): string | null {
  const compact = formatCompactCount(count);
  if (!compact) return null;
  const n = Math.floor(count ?? 0);
  return `${compact} subscriber${n === 1 ? "" : "s"}`;
}

export function formatCompactCount(n: number | undefined): string | null {
  if (n === undefined || !Number.isFinite(n) || n < 0) return null;
  if (n >= 1_000_000_000) {
    const v = n / 1_000_000_000;
    return v >= 10
      ? `${Math.floor(v)}B`
      : `${v.toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return v >= 10
      ? `${Math.floor(v)}M`
      : `${v.toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (n >= 1_000) {
    const v = n / 1_000;
    return v >= 10
      ? `${Math.floor(v)}K`
      : `${v.toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(Math.floor(n));
}

export function formatDuration(sec: number | undefined) {
  if (sec === undefined || !Number.isFinite(sec)) return null;
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export type ThumbnailBadgeInput = {
  durationSeconds?: number;
  isLive?: boolean;
  isUpcoming?: boolean;
};

/** Duration pill on cards: LIVE / Upcoming / formatted length. */
export function formatThumbnailBadge({
  durationSeconds,
  isLive,
  isUpcoming,
}: ThumbnailBadgeInput): string | null {
  if (isUpcoming) return "Upcoming";
  if (isLive) return "Live";
  // Upstream sends 0 for unknown durations (live replays, trending rows): no plate beats "0:00".
  if (!durationSeconds || durationSeconds <= 0) return null;
  return formatDuration(durationSeconds);
}

function formatRelativeFromNow(timestamp: number): string | null {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  // Some upstream fields carry milliseconds instead of seconds.
  const secondsSinceEpoch = timestamp > 1e12 ? timestamp / 1000 : timestamp;
  const now = Math.floor(Date.now() / 1000);
  const rawDelta = now - Math.floor(secondsSinceEpoch);
  // A date in the future is bad data, not "just now".
  if (rawDelta < -60) return null;
  const delta = Math.max(0, rawDelta);

  if (delta < 60) return "just now";
  if (delta < 3600) {
    const n = Math.floor(delta / 60);
    return `${n} minute${n > 1 ? "s" : ""} ago`;
  }
  if (delta < 86_400) {
    const n = Math.floor(delta / 3600);
    return `${n} hour${n > 1 ? "s" : ""} ago`;
  }
  if (delta < 604_800) {
    const n = Math.floor(delta / 86_400);
    return `${n} day${n > 1 ? "s" : ""} ago`;
  }
  if (delta < 2_592_000) {
    const n = Math.floor(delta / 604_800);
    return `${n} week${n > 1 ? "s" : ""} ago`;
  }
  if (delta < 31_536_000) {
    const n = Math.floor(delta / 2_592_000);
    return `${n} month${n > 1 ? "s" : ""} ago`;
  }
  const n = Math.floor(delta / 31_536_000);
  return `${n} year${n > 1 ? "s" : ""} ago`;
}

export function formatPublishedAbsoluteLabel(
  publishedAt: number | undefined,
): string | null {
  if (typeof publishedAt !== "number" || !Number.isFinite(publishedAt)) {
    return null;
  }
  const d = new Date(Math.floor(publishedAt) * 1000);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString();
}

export function formatPublishedDebugTitle(
  publishedText: string | undefined,
  publishedAt: number | undefined,
): string | null {
  const absolute = formatPublishedAbsoluteLabel(publishedAt);
  const text = publishedText?.trim();
  if (absolute && text) return `${absolute} (${text})`;
  if (absolute) return absolute;
  if (text) return text;
  return null;
}

/**
 * Invidious fills unknown dates with "0 seconds ago" (and a matching "now"
 * timestamp), which would label every such row "just now".
 */
function isPlaceholderPublishedText(
  publishedText: string | undefined,
): boolean {
  return /^(?:streamed\s+)?0\s+seconds?\s+ago$/i.test(
    publishedText?.trim() ?? "",
  );
}

/** Upstream relative date string (e.g. Invidious / Piped `publishedText`). */
export function formatPublishedLabel(
  publishedText: string | undefined,
  publishedAt?: number,
): string | null {
  if (isPlaceholderPublishedText(publishedText)) return null;
  if (typeof publishedAt === "number" && Number.isFinite(publishedAt)) {
    const fromTimestamp = formatRelativeFromNow(publishedAt);
    if (fromTimestamp) return fromTimestamp;
  }
  if (!publishedText) return null;
  const t = publishedText.trim();
  if (!t) return null;
  const sec = /^(\d{9,13})s$/i.exec(t);
  if (sec) {
    let s = Number.parseInt(sec[1], 10);
    if (s > 1_000_000_000_000) s = Math.floor(s / 1000);
    const fromUnixText = formatRelativeFromNow(s);
    if (fromUnixText) return fromUnixText;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(t)) {
    const ms = Date.parse(t);
    if (Number.isFinite(ms)) {
      const fromIso = formatRelativeFromNow(Math.floor(ms / 1000));
      if (fromIso) return fromIso;
    }
  }
  return t.length > 56 ? `${t.slice(0, 55)}…` : t;
}
