import { describe, expect, it } from "vitest";
import {
  showsMiniPlayer,
  videoIdFromWatchPath,
} from "@/player/core/mini-player";

describe("videoIdFromWatchPath", () => {
  it("reads the id from a watch route", () => {
    expect(videoIdFromWatchPath("/watch/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(videoIdFromWatchPath("/watch/dQw4w9WgXcQ/")).toBe("dQw4w9WgXcQ");
  });

  it("is null elsewhere", () => {
    expect(videoIdFromWatchPath("/")).toBeNull();
    expect(videoIdFromWatchPath("/watch")).toBeNull();
    expect(videoIdFromWatchPath("/channel/UC123")).toBeNull();
  });
});

describe("showsMiniPlayer", () => {
  const loaded = { videoId: "dQw4w9WgXcQ", purpose: "watch" as const };

  it("shows a watched video away from its page", () => {
    expect(showsMiniPlayer({ loaded, pathname: "/" })).toBe(true);
    expect(showsMiniPlayer({ loaded, pathname: "/watch/otherVideo1" })).toBe(
      true,
    );
  });

  it("hides on the video's own watch page", () => {
    expect(showsMiniPlayer({ loaded, pathname: "/watch/dQw4w9WgXcQ" })).toBe(
      false,
    );
  });

  it("hides on the Shorts page, which plays its own videos", () => {
    expect(showsMiniPlayer({ loaded, pathname: "/shorts" })).toBe(false);
  });

  it("hides when nothing is loaded or the engine plays something else", () => {
    expect(showsMiniPlayer({ loaded: null, pathname: "/" })).toBe(false);
    expect(
      showsMiniPlayer({
        loaded: { videoId: "dQw4w9WgXcQ", purpose: "short" },
        pathname: "/",
      }),
    ).toBe(false);
  });
});
