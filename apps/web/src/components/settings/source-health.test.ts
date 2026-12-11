import { describe, expect, it } from "vitest";
import {
  describeInstanceHealth,
  displayInstanceUrl,
  formatElapsed,
  formatLatency,
  sourceOrigin,
  upstreamErrorText,
} from "@/components/settings/source-health";
import type { InstanceSourceRow } from "@/server/services/proxy";
import type { UpstreamHealthSnapshot } from "@/server/services/upstream-health";

const NOW = 1_800_000_000_000;

function health(
  patch: Partial<UpstreamHealthSnapshot>,
): UpstreamHealthSnapshot {
  return {
    source: "piped",
    url: "https://piped.example",
    status: "unknown",
    latencyMs: null,
    lastCheckedAt: null,
    lastError: null,
    consecutiveFailures: 0,
    cooldownUntil: null,
    ...patch,
  };
}

function row(patch: Partial<InstanceSourceRow>): InstanceSourceRow {
  return {
    envRaw: null,
    envUrl: null,
    envDisabled: false,
    profileOverride: null,
    effectiveUrl: null,
    urls: [],
    preferredUrl: null,
    health: [],
    ...patch,
  };
}

describe("formatLatency", () => {
  it("keeps milliseconds under a second and switches to seconds above", () => {
    expect(formatLatency(180.4)).toBe("180\u00a0ms");
    expect(formatLatency(1400)).toBe("1.4\u00a0s");
    expect(formatLatency(2000)).toBe("2\u00a0s");
  });
});

describe("formatElapsed", () => {
  it("rounds to the coarsest useful unit", () => {
    expect(formatElapsed(NOW - 10_000, NOW)).toBe("just now");
    expect(formatElapsed(NOW - 50_000, NOW)).toBe("1\u00a0min ago");
    expect(formatElapsed(NOW - 4 * 60_000, NOW)).toBe("4\u00a0min ago");
    expect(formatElapsed(NOW - 2 * 3_600_000, NOW)).toBe("2\u00a0h ago");
    expect(formatElapsed(NOW - 26 * 3_600_000, NOW)).toBe("yesterday");
    expect(formatElapsed(NOW - 3 * 86_400_000, NOW)).toBe("3 days ago");
  });

  it("treats a clock slightly ahead of the server as just now", () => {
    expect(formatElapsed(NOW + 5_000, NOW)).toBe("just now");
  });
});

describe("describeInstanceHealth", () => {
  it("shows latency on a healthy instance and when it last answered", () => {
    const view = describeInstanceHealth(
      health({
        status: "healthy",
        latencyMs: 180,
        lastCheckedAt: NOW - 120_000,
      }),
      NOW,
    );
    expect(view).toEqual({
      label: "Healthy · 180\u00a0ms",
      tone: "ok",
      detail: "Last answered 2\u00a0min ago.",
      error: null,
    });
  });

  it("calls a working but slow instance slow", () => {
    const view = describeInstanceHealth(
      health({ status: "healthy", latencyMs: 1400, lastCheckedAt: NOW }),
      NOW,
    );
    expect(view.label).toBe("Slow · 1.4\u00a0s");
    expect(view.tone).toBe("warn");
  });

  it("leaves relative times out until the page knows the time", () => {
    const view = describeInstanceHealth(
      health({ status: "healthy", latencyMs: 90, lastCheckedAt: NOW }),
      null,
    );
    expect(view.detail).toBeNull();
  });

  it("counts failures and keeps the upstream error apart", () => {
    const view = describeInstanceHealth(
      health({
        status: "down",
        consecutiveFailures: 3,
        lastError: "  HTTP 502: Bad gateway ",
      }),
      NOW,
    );
    expect(view).toEqual({
      label: "Down",
      tone: "bad",
      detail: "The last 3 requests failed.",
      error: "HTTP 502: Bad gateway",
    });
    expect(
      describeInstanceHealth(
        health({ status: "degraded", consecutiveFailures: 1 }),
        NOW,
      ).detail,
    ).toBe("The last request failed.");
  });

  it("drops the HTML page an upstream sent back with its error", () => {
    expect(upstreamErrorText('HTTP 404: <!DOCTYPE html><html lang="en">')).toBe(
      "HTTP 404",
    );
    expect(upstreamErrorText("connect ECONNREFUSED 10.0.0.2:8091")).toBe(
      "connect ECONNREFUSED 10.0.0.2:8091",
    );
    expect(upstreamErrorText("   ")).toBeNull();
    expect(upstreamErrorText(null)).toBeNull();
  });

  it("says how long a paused instance stays skipped", () => {
    const view = describeInstanceHealth(
      health({
        status: "cooldown",
        consecutiveFailures: 2,
        cooldownUntil: NOW + 90_000,
      }),
      NOW,
    );
    expect(view.label).toBe("Paused");
    expect(view.detail).toBe(
      "The last 2 requests failed, so owntube skips it for 2\u00a0min.",
    );
    expect(
      describeInstanceHealth(
        health({ status: "cooldown", consecutiveFailures: 1 }),
        null,
      ).detail,
    ).toBe("The last request failed, so owntube skips it.");
  });

  it("reports instances nobody has asked yet as not checked", () => {
    expect(describeInstanceHealth(health({}), NOW)).toMatchObject({
      label: "Not checked",
      tone: "neutral",
    });
  });
});

describe("displayInstanceUrl", () => {
  it("hides https but keeps http visible", () => {
    expect(displayInstanceUrl("https://piped.example/api")).toBe(
      "piped.example/api",
    );
    expect(displayInstanceUrl("http://piped-backend:8080")).toBe(
      "http://piped-backend:8080",
    );
  });
});

describe("sourceOrigin", () => {
  it("prefers the account list over the server value", () => {
    expect(
      sourceOrigin(
        row({ profileOverride: "https://mine.example", urls: ["x"] }),
      ),
    ).toBe("account");
    expect(sourceOrigin(row({ urls: ["https://env.example"] }))).toBe("server");
  });

  it("tells a source turned off on the server from one never set", () => {
    expect(sourceOrigin(row({ envDisabled: true, envRaw: "off" }))).toBe("off");
    expect(sourceOrigin(row({}))).toBe("none");
  });
});
