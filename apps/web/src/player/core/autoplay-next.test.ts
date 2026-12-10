import { describe, expect, it } from "vitest";
import {
  countdownProgress,
  endScreen,
  showsEndScreen,
} from "@/player/core/autoplay-next";

const queued = (videoId: string) => ({
  videoId,
  title: videoId,
  channelName: null,
  durationSeconds: null,
});
const related = ["cur", "q1", "w1", "r1", "r2", "r3", "r4", "r5"].map(
  (videoId) => ({ videoId, title: videoId }),
);

describe("endScreen", () => {
  it("plays the queue next and offers four fresh alternatives", () => {
    const screen = endScreen({
      currentVideoId: "cur",
      queue: [queued("cur"), queued("q1")],
      related,
      watchedIds: new Set(["w1"]),
    });
    expect(screen.next?.videoId).toBe("q1");
    expect(screen.alternatives.map((v) => v.videoId)).toEqual([
      "r1",
      "r2",
      "r3",
      "r4",
    ]);
  });

  it("never autoplays a related video", () => {
    const screen = endScreen({
      currentVideoId: "cur",
      queue: [],
      related,
      watchedIds: new Set(),
    });
    expect(screen.next).toBeNull();
    expect(screen.alternatives[0]?.videoId).toBe("q1");
  });
});

describe("showsEndScreen", () => {
  it("only shows on the watch page for regular videos", () => {
    expect(
      showsEndScreen({ isLive: false, purpose: "watch", inMini: false }),
    ).toBe(true);
    expect(
      showsEndScreen({ isLive: true, purpose: "watch", inMini: false }),
    ).toBe(false);
    expect(
      showsEndScreen({ isLive: false, purpose: "short", inMini: false }),
    ).toBe(false);
    expect(
      showsEndScreen({ isLive: false, purpose: "watch", inMini: true }),
    ).toBe(false);
  });
});

describe("countdownProgress", () => {
  it("fills the ring over eight seconds", () => {
    expect(countdownProgress(4_000)).toBe(0.5);
    expect(countdownProgress(9_000)).toBe(1);
    expect(countdownProgress(-5)).toBe(0);
  });
});
