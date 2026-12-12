import { describe, expect, it } from "vitest";
import {
  buildContinueWatching,
  describeVideo,
  formatTimeLeft,
  HOME_ROW_LIMITS,
  type HomeRowSources,
  MAX_FEED_PAGES,
  nextFeedCursor,
  planHomeRows,
} from "@/components/home/home-rows";
import type { ResumeEntry } from "@/server/playback/plan.types";
import type { UnifiedVideo } from "@/server/services/proxy.types";

const video = (videoId: string): UnifiedVideo => ({
  videoId,
  title: `Video ${videoId}`,
});

const videos = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => video(`${prefix}${i + 1}`));

const ids = (list: readonly { videoId: string }[]) =>
  list.map((v) => v.videoId);

const sources = (patch: Partial<HomeRowSources>): HomeRowSources => ({
  feed: [],
  continueWatching: [],
  themes: [],
  fromChannels: [],
  discover: [],
  shorts: [],
  trending: [],
  ...patch,
});

const historyRow = (videoId: string) => ({
  videoId,
  channelId: "UC1",
  videoTitle: `Video ${videoId}`,
  channelName: "Channel",
});

const resume = (
  entries: Record<string, Partial<ResumeEntry>>,
): Map<string, ResumeEntry> =>
  new Map(
    Object.entries(entries).map(([videoId, entry]) => [
      videoId,
      {
        positionSeconds: 300,
        videoDurationSeconds: 600,
        completed: false,
        ...entry,
      },
    ]),
  );

describe("planHomeRows", () => {
  it("fills the feature, then For you, then the grid from the feed", () => {
    const feed = videos("f", 30);
    const rows = planHomeRows(sources({ feed }));
    expect(ids(rows.featured)).toEqual(ids(feed.slice(0, 6)));
    expect(ids(rows.forYou)).toEqual(ids(feed.slice(6, 22)));
    expect(ids(rows.more)).toEqual(ids(feed.slice(22)));
  });

  it("keeps the feed's first screen in place when subscriptions arrive", () => {
    const feed = videos("f", 30);
    const before = planHomeRows(sources({ feed }));
    const after = planHomeRows(
      sources({ feed, fromChannels: [video("f2"), video("c1"), video("f9")] }),
    );
    expect(after.featured).toEqual(before.featured);
    expect(after.forYou).toEqual(before.forYou);
    expect(ids(after.fromChannels)).toEqual(["c1"]);
  });

  it("fills theme rows after For you, each video once", () => {
    const feed = videos("f", 22);
    const rows = planHomeRows(
      sources({
        feed,
        themes: [
          {
            theme: { id: 1, name: "Jeux vidéo" },
            videos: [video("f3"), ...videos("g", 5)],
          },
          {
            theme: { id: 2, name: "High-tech" },
            videos: [video("g1"), video("g2"), ...videos("t", 4)],
          },
        ],
        fromChannels: [video("t1"), video("c1")],
        discover: [video("g1"), video("d1")],
      }),
    );
    expect(rows.themes.map((row) => [row.theme.name, ids(row.videos)])).toEqual(
      [
        ["Jeux vidéo", ["g1", "g2", "g3", "g4", "g5"]],
        ["High-tech", ["t1", "t2", "t3", "t4"]],
      ],
    );
    expect(ids(rows.fromChannels)).toEqual(["c1"]);
    expect(ids(rows.discover)).toEqual(["d1"]);
  });

  it("drops a theme left with too few new videos and frees them", () => {
    const rows = planHomeRows(
      sources({
        feed: videos("f", 22),
        themes: [
          {
            theme: { id: 1, name: "Cuisine" },
            videos: [
              video("f1"),
              video("f2"),
              video("k1"),
              video("k2"),
              video("k2"),
            ],
          },
        ],
        trending: [video("k1")],
      }),
    );
    expect(rows.themes).toEqual([]);
    expect(ids(rows.trending)).toEqual(["k1"]);
  });

  it("keeps short feeds together even when sources overlap", () => {
    const feed = videos("f", 5);
    const rows = planHomeRows(
      sources({ feed: [...feed, ...feed], trending: feed }),
    );
    expect(rows.featured).toEqual(feed);
    expect(rows.forYou).toEqual([]);
    expect(rows.trending).toEqual([]);
    expect(rows.more).toEqual([]);
  });

  it("shows each video once, in the first row that has it", () => {
    const rows = planHomeRows(
      sources({
        feed: [video("a"), video("b"), video("c"), video("d"), video("e")],
        fromChannels: [video("a"), video("b"), video("x")],
        trending: [video("c"), video("x"), video("y")],
        shorts: [video("s1"), video("s1")],
      }),
    );
    expect(ids(rows.fromChannels)).toEqual(["x"]);
    expect(ids(rows.featured)).toEqual(["a", "b", "c", "d", "e"]);
    expect(ids(rows.shorts)).toEqual(["s1"]);
    expect(ids(rows.trending)).toEqual(["y"]);
    expect(rows.more).toEqual([]);
  });

  it("keeps the grid free of what the rows above already show", () => {
    const feed = videos("f", 30);
    const rows = planHomeRows(
      sources({ feed, trending: [video("f25"), video("t1")] }),
    );
    expect(ids(rows.trending)).toEqual(["f25", "t1"]);
    expect(rows.more).toEqual(
      feed.slice(22).filter((video) => video.videoId !== "f25"),
    );
  });

  it("drops repeats inside the feed when pages overlap", () => {
    const rows = planHomeRows(
      sources({ feed: [video("a"), video("b"), video("a"), video("c")] }),
    );
    expect(ids(rows.featured)).toEqual(["a", "b", "c"]);
  });

  it("caps every row", () => {
    const rows = planHomeRows(
      sources({
        feed: videos("f", 60),
        themes: [
          { theme: { id: 1, name: "Musique" }, videos: videos("m", 40) },
        ],
        fromChannels: videos("c", 40),
        shorts: videos("s", 40),
        trending: videos("t", 40),
      }),
    );
    expect(rows.featured).toHaveLength(HOME_ROW_LIMITS.featured);
    expect(rows.forYou).toHaveLength(HOME_ROW_LIMITS.forYou);
    expect(rows.themes[0]?.videos).toHaveLength(HOME_ROW_LIMITS.theme);
    expect(rows.fromChannels).toHaveLength(HOME_ROW_LIMITS.fromChannels);
    expect(rows.shorts).toHaveLength(HOME_ROW_LIMITS.shorts);
    expect(rows.trending).toHaveLength(HOME_ROW_LIMITS.trending);
  });

  it("keeps a video in progress out of the recommendation rows", () => {
    const [item] = buildContinueWatching(
      [historyRow("w1")],
      resume({ w1: {} }),
    );
    const rows = planHomeRows(
      sources({
        feed: [video("w1"), video("h")],
        continueWatching: item ? [item] : [],
      }),
    );
    expect(ids(rows.continueWatching)).toEqual(["w1"]);
    expect(ids(rows.featured)).toEqual(["h"]);
  });
});

describe("buildContinueWatching", () => {
  it("lists videos left part-way, newest first, once each", () => {
    const items = buildContinueWatching(
      [historyRow("a"), historyRow("b"), historyRow("a")],
      resume({ a: { positionSeconds: 150 }, b: {} }),
    );
    expect(items).toEqual([
      {
        videoId: "a",
        title: "Video a",
        channelId: "UC1",
        channelName: "Channel",
        thumbnailUrl: undefined,
        remainingSeconds: 450,
        progress: 0.25,
      },
      expect.objectContaining({ videoId: "b", remainingSeconds: 300 }),
    ]);
  });

  it("leaves out finished, barely started and unknown videos", () => {
    const items = buildContinueWatching(
      [historyRow("done"), historyRow("glance"), historyRow("tail")],
      resume({
        done: { completed: true },
        glance: { positionSeconds: 8 },
        tail: { positionSeconds: 590 },
      }),
    );
    expect(items).toEqual([]);
    expect(buildContinueWatching([historyRow("x")], new Map())).toEqual([]);
  });

  it("keeps a video of unknown length without a time left", () => {
    const [item] = buildContinueWatching(
      [historyRow("a")],
      resume({ a: { videoDurationSeconds: 0 } }),
    );
    expect(item?.remainingSeconds).toBeNull();
    expect(item?.progress).toBe(0);
  });
});

describe("formatTimeLeft", () => {
  it("rounds to minutes and switches to hours past one", () => {
    expect(formatTimeLeft(20)).toBe("Under a minute left");
    expect(formatTimeLeft(12 * 60 + 10)).toBe("12 min left");
    expect(formatTimeLeft(65 * 60)).toBe("1 h 5 min left");
    expect(formatTimeLeft(120 * 60)).toBe("2 h left");
  });
});

describe("nextFeedCursor", () => {
  const page = (count: number, hasMore = true) => ({
    videos: Array.from({ length: count }),
    hasMore,
  });

  it("advances by what the server served, overlap included", () => {
    expect(nextFeedCursor(page(24), [page(24), page(24)])).toBe(48);
  });

  it("stops at the end, on an empty page and at the page cap", () => {
    expect(nextFeedCursor(page(24, false), [page(24, false)])).toBeUndefined();
    expect(nextFeedCursor(page(0), [page(24), page(0)])).toBeUndefined();
    const pages = Array.from({ length: MAX_FEED_PAGES }, () => page(24));
    expect(nextFeedCursor(page(24), pages)).toBeUndefined();
  });
});

describe("describeVideo", () => {
  const base = {
    channelName: "Bench Notes",
    viewCount: 214_000,
    publishedText: "2 days ago",
  };

  it("joins the channel and date by default", () => {
    expect(describeVideo(base)).toBe("Bench Notes · 2 days ago");
  });

  it("adds views when asked and skips what is unknown", () => {
    expect(describeVideo(base, { views: true, date: false })).toBe(
      "Bench Notes · 214K views",
    );
    expect(describeVideo({ viewCount: 0 }, { views: true })).toBe("");
  });
});
