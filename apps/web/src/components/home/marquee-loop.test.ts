import { describe, expect, it } from "vitest";
import {
  loopWindow,
  nearestLoopPosition,
  swipeStep,
  wrapIndex,
} from "@/components/home/marquee-loop";

describe("wrapIndex", () => {
  it("maps any slot, negative ones included, onto a video", () => {
    expect(wrapIndex(0, 6)).toBe(0);
    expect(wrapIndex(7, 6)).toBe(1);
    expect(wrapIndex(-1, 6)).toBe(5);
    expect(wrapIndex(-13, 6)).toBe(5);
  });
});

describe("nearestLoopPosition", () => {
  it("moves forward when the video is ahead", () => {
    expect(nearestLoopPosition(0, 2, 6)).toBe(2);
    expect(nearestLoopPosition(13, 3, 6)).toBe(15);
  });

  it("moves back when the video is closer behind", () => {
    expect(nearestLoopPosition(0, 5, 6)).toBe(-1);
    expect(nearestLoopPosition(7, 0, 6)).toBe(6);
  });

  it("stays put on the video already shown", () => {
    expect(nearestLoopPosition(-4, 2, 6)).toBe(-4);
  });
});

describe("loopWindow", () => {
  it("covers every video around a resting strip", () => {
    expect(loopWindow(0, 0, 6)).toEqual({ first: -4, last: 4 });
  });

  it("keeps the path to the target while the strip catches up", () => {
    expect(loopWindow(2, 9, 6)).toEqual({ first: -2, last: 13 });
    expect(loopWindow(3, -5, 6)).toEqual({ first: -9, last: 7 });
  });

  it("shows a single video alone", () => {
    expect(loopWindow(4, 9, 1)).toEqual({ first: 0, last: 0 });
  });
});

describe("swipeStep", () => {
  it("goes to the next slide on a swipe to the left", () => {
    expect(swipeStep(-80, 400)).toBe(1);
  });

  it("goes to the previous slide on a swipe to the right", () => {
    expect(swipeStep(80, 400)).toBe(-1);
  });

  it("ignores short moves, shorter still on narrow strips", () => {
    expect(swipeStep(-40, 400)).toBe(0);
    expect(swipeStep(-40, 300)).toBe(1);
    expect(swipeStep(-50, 1200)).toBe(0);
  });
});
