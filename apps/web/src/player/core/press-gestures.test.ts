import { describe, expect, it } from "vitest";
import {
  canBoost,
  classifyTap,
  DOUBLE_TAP_MS,
  SEEK_STREAK_MS,
  TAP_SEEK_SECONDS,
  tapZone,
} from "@/player/core/press-gestures";

describe("tapZone", () => {
  it("splits the picture into back, middle and forward", () => {
    expect(tapZone(0)).toBe("back");
    expect(tapZone(0.34)).toBe("back");
    expect(tapZone(0.5)).toBe("middle");
    expect(tapZone(0.66)).toBe("forward");
    expect(tapZone(1)).toBe("forward");
  });
});

describe("classifyTap", () => {
  const seekable = { canSeek: true };

  it("toggles the controls on a first tap", () => {
    const { outcome, streak } = classifyTap(
      null,
      { at: 1000, zone: "forward" },
      seekable,
    );
    expect(outcome).toEqual({ type: "toggle-controls" });
    expect(streak).toEqual({ at: 1000, zone: "forward", seeks: 0 });
  });

  it("seeks forward on a second tap on the right side", () => {
    const first = classifyTap(null, { at: 1000, zone: "forward" }, seekable);
    const second = classifyTap(
      first.streak,
      { at: 1000 + DOUBLE_TAP_MS - 1, zone: "forward" },
      seekable,
    );
    expect(second.outcome).toEqual({
      type: "seek",
      seconds: TAP_SEEK_SECONDS,
      total: TAP_SEEK_SECONDS,
    });
  });

  it("keeps adding up while the taps keep coming", () => {
    let streak = classifyTap(null, { at: 0, zone: "back" }, seekable).streak;
    let outcome = classifyTap(streak, { at: 200, zone: "back" }, seekable);
    streak = outcome.streak;
    outcome = classifyTap(streak, { at: 400, zone: "back" }, seekable);
    expect(outcome.outcome).toEqual({
      type: "seek",
      seconds: -TAP_SEEK_SECONDS,
      total: 2 * TAP_SEEK_SECONDS,
    });
  });

  it("gives a streak that has jumped more time for the next tap", () => {
    const first = classifyTap(null, { at: 0, zone: "forward" }, seekable);
    const second = classifyTap(
      first.streak,
      { at: 200, zone: "forward" },
      seekable,
    );
    const third = classifyTap(
      second.streak,
      { at: 200 + SEEK_STREAK_MS, zone: "forward" },
      seekable,
    );
    expect(third.outcome).toEqual({
      type: "seek",
      seconds: TAP_SEEK_SECONDS,
      total: 2 * TAP_SEEK_SECONDS,
    });
    expect(
      classifyTap(
        third.streak,
        { at: 200 + 2 * SEEK_STREAK_MS + 1, zone: "forward" },
        seekable,
      ).outcome.type,
    ).toBe("toggle-controls");
  });

  it("starts over after a pause, on the other side or in the middle", () => {
    const first = classifyTap(null, { at: 0, zone: "back" }, seekable);
    expect(
      classifyTap(
        first.streak,
        { at: DOUBLE_TAP_MS + 1, zone: "back" },
        seekable,
      ).outcome.type,
    ).toBe("toggle-controls");
    expect(
      classifyTap(first.streak, { at: 100, zone: "forward" }, seekable).outcome
        .type,
    ).toBe("toggle-controls");
    const middle = classifyTap(null, { at: 0, zone: "middle" }, seekable);
    expect(
      classifyTap(middle.streak, { at: 100, zone: "middle" }, seekable).outcome
        .type,
    ).toBe("toggle-controls");
  });

  it("never seeks a live stream", () => {
    const first = classifyTap(
      null,
      { at: 0, zone: "forward" },
      {
        canSeek: false,
      },
    );
    expect(
      classifyTap(
        first.streak,
        { at: 100, zone: "forward" },
        {
          canSeek: false,
        },
      ).outcome.type,
    ).toBe("toggle-controls");
  });
});

describe("canBoost", () => {
  it("boosts only a playing video on demand", () => {
    expect(canBoost({ playing: true, isLive: false })).toBe(true);
    expect(canBoost({ playing: false, isLive: false })).toBe(false);
    expect(canBoost({ playing: true, isLive: true })).toBe(false);
  });
});
