import { describe, expect, it } from "vitest";
import {
  INITIAL_MEDIA_STATE,
  isBusy,
  type MediaEvent,
  type MediaState,
  reduceMediaState,
} from "@/player/core/media-state";

function run(...types: MediaEvent["type"][]): MediaState {
  return types.reduce(
    (state, type) => reduceMediaState(state, { type } as MediaEvent),
    INITIAL_MEDIA_STATE,
  );
}

describe("reduceMediaState", () => {
  it("goes from loading to playing when autoplay starts", () => {
    const state = run("load", "play-requested", "canplay", "playing");
    expect(state.status).toBe("playing");
    expect(isBusy(run("load", "play-requested", "canplay"))).toBe(true);
  });

  it("waits paused when nobody asked to play", () => {
    expect(run("load", "canplay").status).toBe("paused");
  });

  it("treats a stall while playing as buffering, not a pause", () => {
    expect(run("load", "playing", "waiting").status).toBe("buffering");
    expect(run("load", "playing", "waiting", "playing").status).toBe("playing");
  });

  it("returns to paused when autoplay is refused", () => {
    const state = run("load", "play-requested", "canplay", "pause");
    expect(state).toMatchObject({ status: "paused", intent: "pause" });
    expect(isBusy(state)).toBe(false);
  });

  it("replays after the end", () => {
    const ended = run("load", "playing", "pause", "ended");
    expect(ended.status).toBe("ended");
    expect(reduceMediaState(ended, { type: "play-requested" }).status).toBe(
      "buffering",
    );
    expect(reduceMediaState(ended, { type: "seeking" }).status).toBe("paused");
  });

  it("shows the spinner while seeking during playback only", () => {
    expect(isBusy(run("load", "playing", "seeking"))).toBe(true);
    expect(isBusy(run("load", "playing", "pause", "seeking"))).toBe(false);
    expect(isBusy(run("load", "playing", "seeking", "seeked"))).toBe(false);
  });

  it("keeps the error until the next load", () => {
    const failed = run("load", "playing", "error", "pause");
    expect(failed.status).toBe("error");
    expect(reduceMediaState(failed, { type: "load" }).status).toBe("loading");
  });
});
