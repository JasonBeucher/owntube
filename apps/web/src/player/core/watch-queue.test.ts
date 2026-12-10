import { describe, expect, it } from "vitest";
import {
  enqueue,
  nextInQueue,
  parseStoredQueue,
  playNext,
  type QueueItem,
  withoutVideo,
} from "@/player/core/watch-queue";

const item = (videoId: string): QueueItem => ({
  videoId,
  title: `Video ${videoId}`,
  channelName: null,
  durationSeconds: null,
});

describe("parseStoredQueue", () => {
  it("reads current entries and those saved by the previous player", () => {
    expect(
      parseStoredQueue([
        {
          videoId: "a",
          title: "A",
          channelName: "North Lot",
          durationSeconds: 60,
        },
        { href: "/watch/b%2Dc?t=10", title: "B" },
      ]),
    ).toEqual([
      {
        videoId: "a",
        title: "A",
        channelName: "North Lot",
        durationSeconds: 60,
      },
      { videoId: "b-c", title: "B", channelName: null, durationSeconds: null },
    ]);
  });

  it("drops malformed and repeated entries", () => {
    expect(
      parseStoredQueue([
        { videoId: "a", title: "A" },
        { videoId: "a", title: "A again" },
        { href: "/channel/x", title: "Not a video" },
        { videoId: "b" },
        null,
      ]).map((q) => q.videoId),
    ).toEqual(["a"]);
    expect(parseStoredQueue("nope")).toEqual([]);
  });
});

describe("queue edits", () => {
  it("appends without duplicating", () => {
    expect(enqueue([item("a")], item("b")).map((q) => q.videoId)).toEqual([
      "a",
      "b",
    ]);
    expect(enqueue([item("a")], item("a"))).toHaveLength(1);
  });

  it("moves a video to the front for play next", () => {
    expect(
      playNext([item("a"), item("b")], item("b")).map((q) => q.videoId),
    ).toEqual(["b", "a"]);
  });

  it("removes a video and skips the current one when picking next", () => {
    const queue = [item("a"), item("b")];
    expect(withoutVideo(queue, "a").map((q) => q.videoId)).toEqual(["b"]);
    expect(nextInQueue(queue, "a")?.videoId).toBe("b");
    expect(nextInQueue([item("a")], "a")).toBeNull();
  });
});
