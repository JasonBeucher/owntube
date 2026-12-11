import type { InstanceSourceRow } from "@/server/services/proxy";
import type { UpstreamHealthSnapshot } from "@/server/services/upstream-health";

export type HealthTone = "ok" | "warn" | "bad" | "neutral";

export type HealthView = {
  /** Short status for the pill ("Healthy · 180 ms"). */
  label: string;
  tone: HealthTone;
  /** One sentence under the instance address. */
  detail: string | null;
  /** Raw upstream error, shown as technical data. */
  error: string | null;
};

/** Past this response time a working instance is reported as slow. */
export const SLOW_LATENCY_MS = 1000;

/** Keeps a number and its unit on the same line. */
const NBSP = "\u00a0";

export function formatLatency(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}${NBSP}ms`;
  return `${(ms / 1000).toFixed(1).replace(/\.0$/, "")}${NBSP}s`;
}

/** "just now", "4 min ago", "2 h ago", "3 days ago". */
export function formatElapsed(fromMs: number, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - fromMs) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}${NBSP}min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}${NBSP}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

function formatWait(untilMs: number, nowMs: number): string {
  const seconds = Math.max(1, Math.ceil((untilMs - nowMs) / 1000));
  if (seconds < 60) return `${seconds}${NBSP}s`;
  return `${Math.ceil(seconds / 60)}${NBSP}min`;
}

function failedRequests(count: number): string {
  return count <= 1
    ? "The last request failed"
    : `The last ${count} requests failed`;
}

/** Keeps "HTTP 404" when the upstream answered with a whole HTML page. */
export function upstreamErrorText(
  raw: string | null | undefined,
): string | null {
  const text = raw?.trim();
  if (!text) return null;
  const markup = text.search(/:\s*</);
  return markup > 0 ? text.slice(0, markup) : text;
}

/**
 * Turns the server's health record for one instance into what the Sources
 * cards show. `nowMs` is null until the page has hydrated, so the server
 * HTML never contains a relative time that the client would contradict.
 */
export function describeInstanceHealth(
  health: UpstreamHealthSnapshot,
  nowMs: number | null,
): HealthView {
  const error = upstreamErrorText(health.lastError);
  switch (health.status) {
    case "disabled":
      return { label: "Off", tone: "neutral", detail: null, error: null };
    case "unknown":
      return {
        label: "Not checked",
        tone: "neutral",
        detail: "Not used since the server started.",
        error: null,
      };
    case "healthy": {
      const latency = health.latencyMs;
      const slow = latency !== null && latency >= SLOW_LATENCY_MS;
      const label =
        latency === null
          ? "Healthy"
          : `${slow ? "Slow" : "Healthy"} · ${formatLatency(latency)}`;
      const detail =
        nowMs !== null && health.lastCheckedAt !== null
          ? `Last answered ${formatElapsed(health.lastCheckedAt, nowMs)}.`
          : null;
      return { label, tone: slow ? "warn" : "ok", detail, error: null };
    }
    case "degraded":
      return {
        label: "Unstable",
        tone: "warn",
        detail: `${failedRequests(health.consecutiveFailures)}.`,
        error,
      };
    case "down":
      return {
        label: "Down",
        tone: "bad",
        detail: `${failedRequests(health.consecutiveFailures)}.`,
        error,
      };
    case "cooldown": {
      const wait =
        nowMs !== null && health.cooldownUntil !== null
          ? ` for ${formatWait(health.cooldownUntil, nowMs)}`
          : "";
      return {
        label: "Paused",
        tone: "bad",
        detail: `${failedRequests(health.consecutiveFailures)}, so owntube skips it${wait}.`,
        error,
      };
    }
  }
}

/** Drops `https://`, the usual case; plain `http://` stays visible because it matters. */
export function displayInstanceUrl(url: string): string {
  return url.replace(/^https:\/\//i, "");
}

export type SourceOrigin =
  /** Instances saved on this account. */
  | "account"
  /** The server's environment value. */
  | "server"
  /** Explicitly turned off in the server environment. */
  | "off"
  /** Nothing configured anywhere. */
  | "none";

export function sourceOrigin(row: InstanceSourceRow): SourceOrigin {
  if (row.profileOverride) return "account";
  if (row.urls.length > 0) return "server";
  return row.envDisabled ? "off" : "none";
}
