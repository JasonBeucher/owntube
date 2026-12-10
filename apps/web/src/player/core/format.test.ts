import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatClockForSpeech,
  parseStartParam,
} from "@/player/core/format";

describe("formatClock", () => {
  it.each([
    [0, "0:00"],
    [5.9, "0:05"],
    [723, "12:03"],
    [3723, "1:02:03"],
    [-4, "0:00"],
    [Number.NaN, "0:00"],
  ])("formats %s as %s", (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });
});

describe("formatClockForSpeech", () => {
  it("spells out each unit", () => {
    expect(formatClockForSpeech(3723)).toBe("1 hour 2 minutes 3 seconds");
    expect(formatClockForSpeech(60)).toBe("1 minute");
    expect(formatClockForSpeech(0)).toBe("0 seconds");
  });
});

describe("parseStartParam", () => {
  it.each([
    ["90", 90],
    ["90s", 90],
    ["1m30s", 90],
    ["1h2m3s", 3723],
    ["2m", 120],
  ])("reads %s as %s seconds", (raw, expected) => {
    expect(parseStartParam(raw)).toBe(expected);
  });

  it("rejects missing and malformed values", () => {
    expect(parseStartParam(null)).toBeNull();
    expect(parseStartParam("")).toBeNull();
    expect(parseStartParam("abc")).toBeNull();
    expect(parseStartParam("1:30")).toBeNull();
  });
});
