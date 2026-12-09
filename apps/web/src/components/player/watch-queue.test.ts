import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumeWatchQueueVideo,
  readWatchQueue,
  watchQueueItemVideoId,
  withoutWatchQueueVideo,
  writeWatchQueue,
} from "@/components/player/watch-queue";

function createStorageMock() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("watchQueueItemVideoId", () => {
  it("extracts the id from watch hrefs", () => {
    expect(watchQueueItemVideoId("/watch/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(watchQueueItemVideoId("/watch/dQw4w9WgXcQ?t=42")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(watchQueueItemVideoId("/watch/a%2Db")).toBe("a-b");
  });

  it("returns null for non-watch hrefs", () => {
    expect(watchQueueItemVideoId("/channel/UC1")).toBeNull();
    expect(watchQueueItemVideoId("/watch/")).toBeNull();
  });
});

describe("withoutWatchQueueVideo", () => {
  it("drops only the entries for the given video", () => {
    const queue = [
      { href: "/watch/aaaaa", title: "A" },
      { href: "/watch/bbbbb?t=10", title: "B" },
      { href: "/watch/ccccc", title: "C" },
    ];
    expect(withoutWatchQueueVideo(queue, "bbbbb")).toEqual([
      { href: "/watch/aaaaa", title: "A" },
      { href: "/watch/ccccc", title: "C" },
    ]);
  });
});

describe("consumeWatchQueueVideo", () => {
  const dispatchEvent = vi.fn();

  beforeEach(() => {
    dispatchEvent.mockClear();
    vi.stubGlobal("window", {
      localStorage: createStorageMock(),
      dispatchEvent,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("removes the opened video so next does not replay it", () => {
    writeWatchQueue([
      { href: "/watch/aaaaa", title: "A" },
      { href: "/watch/bbbbb", title: "B" },
    ]);
    dispatchEvent.mockClear();

    consumeWatchQueueVideo("aaaaa");

    expect(readWatchQueue()).toEqual([{ href: "/watch/bbbbb", title: "B" }]);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it("leaves the queue untouched when the video is not queued", () => {
    writeWatchQueue([{ href: "/watch/aaaaa", title: "A" }]);
    dispatchEvent.mockClear();

    consumeWatchQueueVideo("zzzzz");

    expect(readWatchQueue()).toEqual([{ href: "/watch/aaaaa", title: "A" }]);
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
});
