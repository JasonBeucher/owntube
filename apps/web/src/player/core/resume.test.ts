import { describe, expect, it } from "vitest";
import {
  initialPosition,
  resumeFraction,
  resumeStart,
} from "@/player/core/resume";

const entry = (positionSeconds: number, videoDurationSeconds = 600) => ({
  positionSeconds,
  videoDurationSeconds,
  completed: false,
});

describe("resumeStart", () => {
  it("resumes from the saved position", () => {
    expect(resumeStart(entry(312))).toBe(312);
  });

  it("starts over near the beginning, near the end and after completion", () => {
    expect(resumeStart(entry(12))).toBe(0);
    expect(resumeStart(entry(590))).toBe(0);
    expect(resumeStart({ ...entry(312), completed: true })).toBe(0);
    expect(resumeStart(null)).toBe(0);
  });

  it("resumes when the length is unknown", () => {
    expect(resumeStart(entry(312, 0))).toBe(312);
  });
});

describe("resumeFraction", () => {
  it("draws partial and finished progress", () => {
    expect(resumeFraction(entry(300))).toBe(0.5);
    expect(resumeFraction({ ...entry(10), completed: true })).toBe(1);
  });

  it("draws nothing for a glance or an unknown length", () => {
    expect(resumeFraction(entry(5))).toBeNull();
    expect(resumeFraction(entry(300, 0))).toBeNull();
    expect(resumeFraction(undefined)).toBeNull();
  });
});

describe("initialPosition", () => {
  it("lets a ?t= link win over the saved position", () => {
    expect(
      initialPosition({ isLive: false, startParam: 42, resume: entry(312) }),
    ).toBe(42);
  });

  it("falls back to the saved position", () => {
    expect(
      initialPosition({ isLive: false, startParam: null, resume: entry(312) }),
    ).toBe(312);
  });

  it("joins live streams at the live edge", () => {
    expect(
      initialPosition({ isLive: true, startParam: 42, resume: entry(312) }),
    ).toBe(0);
  });
});
