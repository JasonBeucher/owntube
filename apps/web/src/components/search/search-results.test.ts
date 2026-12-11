import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDidYouMeanSuggestions,
  buildHistoryMatches,
  describeSearchFailure,
  type HistoryMatchRow,
  MAX_SEARCH_PAGES,
  mergeSearchVideos,
  nextSearchContinuation,
  readSearchQuery,
  SEARCH_QUERY_MAX,
  sortChannelsBySubscribers,
} from "@/components/search/search-results";

function page(ids: string[], continuation: string | null = null) {
  return { videos: ids.map((videoId) => ({ videoId })), continuation };
}

describe("readSearchQuery", () => {
  it("trims the query and ignores repeated or missing params", () => {
    expect(readSearchQuery("  synth repair ")).toBe("synth repair");
    expect(readSearchQuery(["a", "b"])).toBe("");
    expect(readSearchQuery(undefined)).toBe("");
  });

  it("cuts a query to what the server accepts", () => {
    expect(readSearchQuery("x".repeat(600))).toHaveLength(SEARCH_QUERY_MAX);
  });
});

describe("sortChannelsBySubscribers", () => {
  it("puts the most followed channel first, unknown counts last", () => {
    const sorted = sortChannelsBySubscribers([
      { channelId: "a", name: "A", subscriberCount: 10 },
      { channelId: "b", name: "B" },
      { channelId: "c", name: "C", subscriberCount: 5000 },
    ]);
    expect(sorted.map((c) => c.channelId)).toEqual(["c", "a", "b"]);
  });
});

describe("nextSearchContinuation", () => {
  it("follows the source's continuation", () => {
    const first = page(["a", "b"], "2");
    expect(nextSearchContinuation(first, [first], null, [null])).toBe("2");
  });

  it("stops when the source has no more", () => {
    const first = page(["a"]);
    expect(
      nextSearchContinuation(first, [first], null, [null]),
    ).toBeUndefined();
  });

  it("stops when a continuation comes round again", () => {
    const first = page(["a"], "2");
    const second = page(["b"], "2");
    expect(
      nextSearchContinuation(second, [first, second], "2", [null, "2"]),
    ).toBeUndefined();
  });

  it("stops when a page only repeats earlier videos", () => {
    const first = page(["a", "b"], "t2");
    const second = page(["b", "a"], "t3");
    expect(
      nextSearchContinuation(second, [first, second], "t2", [null, "t2"]),
    ).toBeUndefined();
  });

  it("goes on when a page brings at least one new video", () => {
    const first = page(["a", "b"], "t2");
    const second = page(["b", "c"], "t3");
    expect(
      nextSearchContinuation(second, [first, second], "t2", [null, "t2"]),
    ).toBe("t3");
  });

  it("stops at the page cap", () => {
    const pages = Array.from({ length: MAX_SEARCH_PAGES }, (_, i) =>
      page([`v${i}`], String(i + 2)),
    );
    const params = [null, ...pages.slice(0, -1).map((_, i) => String(i + 2))];
    expect(
      nextSearchContinuation(
        pages[pages.length - 1],
        pages,
        params[params.length - 1],
        params,
      ),
    ).toBeUndefined();
  });
});

describe("mergeSearchVideos", () => {
  it("keeps page order and drops repeats", () => {
    expect(
      mergeSearchVideos([page(["a", "b"]), page(["b", "c"])]).map(
        (v) => v.videoId,
      ),
    ).toEqual(["a", "b", "c"]);
  });
});

describe("buildDidYouMeanSuggestions", () => {
  it("offers looser versions of the query", () => {
    expect(
      buildDidYouMeanSuggestions(
        "Daft Punk - Around the World (Official Video)",
      ),
    ).toEqual([
      "Daft Punk Around the World Official Video",
      "Daft Punk Around the World",
      "Daft Punk Around the",
    ]);
  });

  it("offers nothing that equals the query", () => {
    expect(buildDidYouMeanSuggestions("lofi")).toEqual([]);
    expect(buildDidYouMeanSuggestions("   ")).toEqual([]);
  });
});

describe("buildHistoryMatches", () => {
  const now = 1_800_000_000;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now * 1000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function row(overrides: Partial<HistoryMatchRow>): HistoryMatchRow {
    return {
      id: 1,
      videoId: "abc12345678",
      channelId: "UC1",
      videoTitle: "Restoring a synth",
      channelName: "Bench Notes",
      startedAt: now - 3 * 86_400,
      positionSeconds: 0,
      videoDurationSeconds: 600,
      completed: 0,
      ...overrides,
    };
  }

  it("lists each video once, newest viewing first", () => {
    const matches = buildHistoryMatches([
      row({ id: 3, videoId: "aaaaaaaaaaa", startedAt: now - 60 * 5 }),
      row({ id: 2, videoId: "bbbbbbbbbbb" }),
      row({ id: 1, videoId: "aaaaaaaaaaa", startedAt: now - 86_400 * 9 }),
    ]);
    expect(matches.map((m) => m.videoId)).toEqual([
      "aaaaaaaaaaa",
      "bbbbbbbbbbb",
    ]);
    expect(matches[0]?.meta).toBe("Bench Notes · watched 5 minutes ago");
  });

  it("says a finished video is finished", () => {
    const [match] = buildHistoryMatches([
      row({ completed: 1, positionSeconds: 600 }),
    ]);
    expect(match?.meta).toBe("Bench Notes · watched 3 days ago · finished");
    expect(match?.progress).toBe(1);
  });

  it("says how long is left on a video left part-way", () => {
    const [match] = buildHistoryMatches([row({ positionSeconds: 60 })]);
    expect(match?.meta).toBe("Bench Notes · watched 3 days ago · 9 min left");
    expect(match?.progress).toBeCloseTo(0.1);
  });

  it("says nothing of progress on a video barely started", () => {
    const [match] = buildHistoryMatches([
      row({ positionSeconds: 2, videoDurationSeconds: 29 }),
    ]);
    expect(match?.meta).toBe("Bench Notes · watched 3 days ago");
    expect(match?.progress).toBeNull();
  });
});

describe("describeSearchFailure", () => {
  it("asks to wait when searches come too fast", () => {
    expect(describeSearchFailure("TOO_MANY_REQUESTS").title).toBe(
      "Too many searches in a row.",
    );
  });

  it("blames the sources otherwise", () => {
    expect(describeSearchFailure("BAD_GATEWAY").title).toBe(
      "Search didn't go through.",
    );
    expect(describeSearchFailure(undefined).hint).toContain("video sources");
  });
});
