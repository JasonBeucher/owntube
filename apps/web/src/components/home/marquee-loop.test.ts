import { describe, expect, it } from "vitest";
import {
  buildLoopTrack,
  loopedScrollLeft,
} from "@/components/home/marquee-loop";

const keyOf = (id: string) => id;

describe("buildLoopTrack", () => {
  it("wraps the originals between a copy of the last and a copy of the first", () => {
    const track = buildLoopTrack(["a", "b", "c"], keyOf);
    expect(track.map((slide) => slide.key)).toEqual([
      "copy-before-c",
      "a",
      "b",
      "c",
      "copy-after-a",
    ]);
    expect(track.map((slide) => slide.position)).toEqual([2, 0, 1, 2, 0]);
    expect(track.map((slide) => slide.copy)).toEqual([
      true,
      false,
      false,
      false,
      true,
    ]);
  });

  it("does not loop a single slide or none", () => {
    expect(buildLoopTrack(["a"], keyOf)).toEqual([
      { item: "a", position: 0, copy: false, key: "a" },
    ]);
    expect(buildLoopTrack([], keyOf)).toEqual([]);
  });
});

describe("loopedScrollLeft", () => {
  const step = 1000;

  it("moves from the copy of the last slide to the last slide", () => {
    expect(loopedScrollLeft(0, step, 3)).toBe(3000);
    expect(loopedScrollLeft(120, step, 3)).toBe(3120);
  });

  it("moves from the copy of the first slide to the first slide", () => {
    expect(loopedScrollLeft(4000, step, 3)).toBe(1000);
  });

  it("leaves an original slide alone", () => {
    expect(loopedScrollLeft(1000, step, 3)).toBeNull();
    expect(loopedScrollLeft(3000, step, 3)).toBeNull();
  });

  it("does nothing without a loop or a measured step", () => {
    expect(loopedScrollLeft(0, step, 1)).toBeNull();
    expect(loopedScrollLeft(0, 0, 3)).toBeNull();
  });
});
