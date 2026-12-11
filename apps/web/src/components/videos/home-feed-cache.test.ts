import type { InfiniteData } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  type HomeFeedPage,
  withoutFeedChannel,
  withoutFeedVideo,
} from "@/components/videos/home-feed-cache";

const page = (
  videos: { videoId: string; channelId?: string }[],
): HomeFeedPage => ({
  kind: "personalized",
  videos: videos.map((v) => ({ ...v, title: v.videoId })),
  coldStart: false,
  refreshing: false,
  hasMore: true,
  region: "US",
  category: null,
});

const feed = (): InfiniteData<HomeFeedPage> => ({
  pages: [
    page([
      { videoId: "a", channelId: "UC1" },
      { videoId: "b", channelId: "UC2" },
    ]),
    page([
      { videoId: "c", channelId: "UC1" },
      { videoId: "a", channelId: "UC1" },
    ]),
  ],
  pageParams: [0, 2],
});

const ids = (data: InfiniteData<HomeFeedPage> | undefined) =>
  data?.pages.map((p) => p.videos.map((v) => v.videoId));

describe("withoutFeedVideo", () => {
  it("drops the video from every cached page", () => {
    expect(ids(withoutFeedVideo(feed(), "a"))).toEqual([["b"], ["c"]]);
  });

  it("keeps the cursors and page flags", () => {
    const patched = withoutFeedVideo(feed(), "b");
    expect(patched?.pageParams).toEqual([0, 2]);
    expect(patched?.pages[0]?.hasMore).toBe(true);
  });

  it("leaves the original cache untouched", () => {
    const original = feed();
    withoutFeedVideo(original, "a");
    expect(ids(original)).toEqual([
      ["a", "b"],
      ["c", "a"],
    ]);
  });

  it("does nothing before the feed has loaded", () => {
    expect(withoutFeedVideo(undefined, "a")).toBeUndefined();
  });
});

describe("withoutFeedChannel", () => {
  it("drops every video of the channel", () => {
    expect(ids(withoutFeedChannel(feed(), "UC1"))).toEqual([["b"], []]);
  });
});
