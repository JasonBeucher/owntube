import { describe, expect, it } from "vitest";
import { decideRecovery } from "@/player/core/recovery";
import type { SourceCandidate } from "@/server/playback/plan.types";

const hls: SourceCandidate = { id: "hls", kind: "hls", src: "/m.m3u8" };
const progressive = (id: string, height: number): SourceCandidate => ({
  id,
  kind: "muxed",
  label: `${height}p`,
  height,
  src: `/${height}`,
});
const p1080 = progressive("muxed-0", 1080);
const p720 = progressive("muxed-1", 720);
const p360 = progressive("muxed-2", 360);
const usable = [hls, p1080, p720, p360];

function decide(over: Partial<Parameters<typeof decideRecovery>[0]>) {
  return decideRecovery({
    usable,
    current: hls,
    failure: "media",
    tried: new Set(),
    planRefreshed: false,
    preferredHeight: 1080,
    ...over,
  });
}

describe("decideRecovery", () => {
  it("refreshes the plan once after a network failure or a stall", () => {
    expect(decide({ failure: "network" })).toEqual({ type: "refresh-plan" });
    expect(decide({ failure: "stalled" })).toEqual({ type: "refresh-plan" });
    expect(decide({ failure: "network", planRefreshed: true }).type).toBe(
      "switch",
    );
  });

  it("moves from failing HLS to the progressive rung matching the preference", () => {
    expect(decide({ preferredHeight: 720 })).toMatchObject({
      type: "switch",
      candidate: { id: "muxed-1" },
    });
  });

  it("tries HLS before stepping down when a progressive source fails", () => {
    expect(decide({ current: p1080 })).toMatchObject({
      candidate: { id: "hls" },
    });
  });

  it("steps down rather than up once HLS has failed too", () => {
    expect(
      decide({ current: p720, tried: new Set(["hls", "muxed-1"]) }),
    ).toMatchObject({ candidate: { id: "muxed-2" } });
  });

  it("gives up when every source failed", () => {
    expect(
      decide({
        current: p360,
        tried: new Set(["hls", "muxed-0", "muxed-1", "muxed-2"]),
      }),
    ).toEqual({ type: "give-up" });
  });
});
