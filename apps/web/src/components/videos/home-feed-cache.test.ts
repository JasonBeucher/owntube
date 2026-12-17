import type { InfiniteData } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  type HomeFeedPage,
  type ResumePositionsData,
  type SubscriptionFeedPage,
  type ThemeFeedData,
  type ThemeRowsData,
  withoutFeedChannel,
  withoutFeedVideo,
  withoutThemeFeedVideo,
  withoutThemeRowsVideo,
  withResumeVideoCompleted,
  withSubscriptionVideoWatched,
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

describe("watched cache patches", () => {
  it("drops the video from cached theme rows and theme feeds", () => {
    const rows: ThemeRowsData = {
      enabled: true,
      running: false,
      rows: [
        {
          theme: { id: 1, name: "Tech" },
          videos: [
            { videoId: "a", title: "A" },
            { videoId: "b", title: "B" },
          ],
        },
      ],
    };
    expect(
      withoutThemeRowsVideo(rows, "a")?.rows[0]?.videos.map((v) => v.videoId),
    ).toEqual(["b"]);

    const themeFeed: ThemeFeedData = {
      theme: { id: 1, name: "Tech", description: "", hiddenOnHome: false },
      videos: [
        { videoId: "a", title: "A" },
        { videoId: "b", title: "B" },
      ],
    };
    expect(
      withoutThemeFeedVideo(themeFeed, "a")?.videos.map((v) => v.videoId),
    ).toEqual(["b"]);
  });

  it("marks the video as watched in cached subscription feed pages", () => {
    const subs: InfiniteData<SubscriptionFeedPage> = {
      pages: [
        {
          videos: [
            { videoId: "a", title: "A", watched: false },
            { videoId: "b", title: "B", watched: false },
          ],
          nextCursor: null,
        },
      ],
      pageParams: [undefined],
    };
    expect(
      withSubscriptionVideoWatched(subs, "a")?.pages[0]?.videos.map((v) => ({
        videoId: v.videoId,
        watched: v.watched,
      })),
    ).toEqual([
      { videoId: "a", watched: true },
      { videoId: "b", watched: false },
    ]);
  });

  it("marks a matching resume entry as completed", () => {
    const entries: ResumePositionsData = [
      {
        videoId: "a",
        positionSeconds: 120,
        videoDurationSeconds: 600,
        completed: false,
      },
      {
        videoId: "b",
        positionSeconds: 50,
        videoDurationSeconds: 300,
        completed: false,
      },
    ];
    expect(withResumeVideoCompleted(entries, "a", 0)).toEqual([
      {
        videoId: "a",
        positionSeconds: 600,
        videoDurationSeconds: 600,
        completed: true,
      },
      {
        videoId: "b",
        positionSeconds: 50,
        videoDurationSeconds: 300,
        completed: false,
      },
    ]);
  });
});
