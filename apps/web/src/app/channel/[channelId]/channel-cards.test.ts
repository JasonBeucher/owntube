import { describe, expect, it } from "vitest";
import {
  channelVideoMeta,
  RESUME_LOOKUP_LIMIT,
  resumeLookupIds,
  resumeProgressById,
} from "@/app/channel/[channelId]/channel-cards";

describe("channelVideoMeta", () => {
  it("puts the date before the views", () => {
    expect(
      channelVideoMeta({ publishedText: "3 hours ago", viewCount: 1_800_000 }),
    ).toBe("3 hours ago · 1.8M views");
  });

  it("leaves out what the source didn't send", () => {
    expect(channelVideoMeta({ publishedText: "2 days ago" })).toBe(
      "2 days ago",
    );
    expect(channelVideoMeta({ viewCount: 940_000 })).toBe("940K views");
    expect(channelVideoMeta({ viewCount: 0 })).toBe("");
  });
});

describe("resumeLookupIds", () => {
  it("lists each video once, in order", () => {
    expect(
      resumeLookupIds([{ videoId: "a" }, { videoId: "b" }, { videoId: "a" }]),
    ).toEqual(["a", "b"]);
  });

  it("stays within what the API takes", () => {
    const videos = Array.from({ length: RESUME_LOOKUP_LIMIT + 5 }, (_, i) => ({
      videoId: `v${i}`,
    }));
    expect(resumeLookupIds(videos)).toHaveLength(RESUME_LOOKUP_LIMIT);
  });
});

describe("resumeProgressById", () => {
  it("maps each video to how far it was watched", () => {
    const progress = resumeProgressById([
      {
        videoId: "half",
        positionSeconds: 300,
        videoDurationSeconds: 600,
        completed: false,
      },
      {
        videoId: "done",
        positionSeconds: 10,
        videoDurationSeconds: 600,
        completed: true,
      },
    ]);
    expect(progress.get("half")).toBe(0.5);
    expect(progress.get("done")).toBe(1);
  });

  it("skips videos barely started or of unknown length", () => {
    const progress = resumeProgressById([
      {
        videoId: "barely",
        positionSeconds: 3,
        videoDurationSeconds: 600,
        completed: false,
      },
      {
        videoId: "unknown",
        positionSeconds: 120,
        videoDurationSeconds: 0,
        completed: false,
      },
    ]);
    expect(progress.size).toBe(0);
  });
});
