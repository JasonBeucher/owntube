import { describe, expect, it } from "vitest";
import {
  placeRequestedShortFirst,
  shortCardFromVideoDetail,
} from "@/lib/shorts-deep-link";
import type { UnifiedVideo, VideoDetail } from "@/server/services/proxy.types";

function short(videoId: string): UnifiedVideo {
  return { videoId, title: `Short ${videoId}` };
}

describe("placeRequestedShortFirst", () => {
  it("prepends a short missing from the feed", () => {
    const result = placeRequestedShortFirst(
      [short("aaaaaaaaaaa"), short("bbbbbbbbbbb")],
      short("ccccccccccc"),
    );
    expect(result.map((v) => v.videoId)).toEqual([
      "ccccccccccc",
      "aaaaaaaaaaa",
      "bbbbbbbbbbb",
    ]);
  });

  it("moves a short already in the feed to the front without duplicating it", () => {
    const result = placeRequestedShortFirst(
      [short("aaaaaaaaaaa"), short("bbbbbbbbbbb"), short("ccccccccccc")],
      short("bbbbbbbbbbb"),
    );
    expect(result.map((v) => v.videoId)).toEqual([
      "bbbbbbbbbbb",
      "aaaaaaaaaaa",
      "ccccccccccc",
    ]);
  });
});

describe("shortCardFromVideoDetail", () => {
  it("keeps card metadata and drops playback-only fields", () => {
    const detail: VideoDetail = {
      videoId: "aaaaaaaaaaa",
      title: "A short",
      channelId: "UC123",
      channelName: "Channel",
      durationSeconds: 42,
      viewCount: 1000,
      audioSources: [],
      videoSources: [],
      sourceUsed: "piped",
    };
    expect(shortCardFromVideoDetail(detail)).toEqual({
      videoId: "aaaaaaaaaaa",
      title: "A short",
      channelId: "UC123",
      channelName: "Channel",
      durationSeconds: 42,
      viewCount: 1000,
    });
  });
});
