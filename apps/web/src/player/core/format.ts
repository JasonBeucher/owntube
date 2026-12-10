/** Player clock: `0:05`, `12:03`, `1:02:03`. Negative and unknown times read `0:00`. */
export function formatClock(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`;
  }
  return `${minutes}:${secs}`;
}

/** Spoken form for screen readers: "1 hour 2 minutes 3 seconds". */
export function formatClockForSpeech(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const parts: string[] = [];
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  if (secs || parts.length === 0) {
    parts.push(`${secs} second${secs === 1 ? "" : "s"}`);
  }
  return parts.join(" ");
}

const START_PARAM = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i;

/**
 * Reads a `?t=` start time the way YouTube links write it: `90`, `90s`,
 * `1m30s` or `1h2m3s`. Returns null when the value is missing or malformed.
 */
export function parseStartParam(raw: string | null | undefined): number | null {
  const value = raw?.trim();
  if (!value) return null;
  const match = START_PARAM.exec(value);
  if (!match || (!match[1] && !match[2] && !match[3])) return null;
  const seconds =
    Number(match[1] ?? 0) * 3600 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0);
  return Number.isFinite(seconds) ? seconds : null;
}
