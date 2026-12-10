import { describe, expect, it } from "vitest";
import {
  commandForKey,
  frameStepSeconds,
  nextPlaybackRate,
} from "@/player/core/hotkeys";

function press(
  key: string,
  over: Partial<Parameters<typeof commandForKey>[0]> = {},
  isLive = false,
) {
  return commandForKey(
    {
      key,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      ...over,
    },
    { isLive },
  );
}

describe("commandForKey", () => {
  it("maps YouTube's playback keys", () => {
    expect(press(" ")).toEqual({ type: "toggle-play" });
    expect(press("K")).toEqual({ type: "toggle-play" });
    expect(press("j")).toEqual({ type: "seek-by", seconds: -10 });
    expect(press("ArrowRight")).toEqual({ type: "seek-by", seconds: 5 });
    expect(press("ArrowUp")).toEqual({ type: "volume-by", delta: 0.05 });
    expect(press("c")).toEqual({ type: "toggle-captions" });
    expect(press("t")).toEqual({ type: "toggle-theater" });
    expect(press("i")).toEqual({ type: "toggle-mini" });
  });

  it("jumps to tenths with digits and to the ends with Home and End", () => {
    expect(press("3")).toEqual({ type: "seek-to-fraction", fraction: 0.3 });
    expect(press("End")).toEqual({ type: "seek-to-fraction", fraction: 1 });
  });

  it("has no tenths or ends on live streams", () => {
    expect(press("3", {}, true)).toBeNull();
    expect(press("Home", {}, true)).toBeNull();
    expect(press("l", {}, true)).toEqual({ type: "seek-by", seconds: 10 });
  });

  it("reads shifted keys for speed and next video", () => {
    expect(press(">", { shiftKey: true })).toEqual({
      type: "rate-by",
      delta: 0.25,
    });
    expect(press("N", { shiftKey: true })).toEqual({ type: "next-video" });
  });

  it("leaves modified presses to the browser", () => {
    expect(press("f", { ctrlKey: true })).toBeNull();
    expect(press("l", { metaKey: true })).toBeNull();
    expect(press("q")).toBeNull();
  });
});

describe("nextPlaybackRate", () => {
  it("steps within the offered range", () => {
    expect(nextPlaybackRate(1, 0.25)).toBe(1.25);
    expect(nextPlaybackRate(2, 0.25)).toBe(2);
    expect(nextPlaybackRate(0.25, -0.25)).toBe(0.25);
  });
});

describe("frameStepSeconds", () => {
  it("moves about one frame", () => {
    expect(frameStepSeconds(-1)).toBeCloseTo(-1 / 30);
  });
});
