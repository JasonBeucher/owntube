import { describe, expect, it } from "vitest";
import {
  activeIndexFromScroll,
  afterPage,
  appendShorts,
  INITIAL_PAGING,
  needsMore,
  SHORTS_POOL_SIZE,
  shortSlot,
  shortsCommandForKey,
  withoutSeen,
} from "@/player/core/shorts-feed";
import type { UnifiedVideo } from "@/server/services/proxy.types";

const short = (videoId: string): UnifiedVideo => ({ videoId, title: videoId });
const ids = (videos: readonly UnifiedVideo[]) => videos.map((v) => v.videoId);

describe("withoutSeen", () => {
  it("drops seen shorts but keeps the one the link asked for", () => {
    const videos = [short("a"), short("b"), short("c")];
    expect(ids(withoutSeen(videos, new Set(["a", "b"]), "a"))).toEqual([
      "a",
      "c",
    ]);
  });
});

describe("appendShorts", () => {
  it("adds only shorts that are new and unseen, after the existing ones", () => {
    const result = appendShorts(
      [short("a")],
      [short("a"), short("b"), short("c")],
      new Set(["c"]),
    );
    expect(ids(result.items)).toEqual(["a", "b"]);
    expect(result.added).toBe(1);
  });

  it("lets seen shorts back in when told to recycle", () => {
    const result = appendShorts([short("a")], [short("c")], null);
    expect(ids(result.items)).toEqual(["a", "c"]);
  });

  it("never repeats a short within one page", () => {
    const result = appendShorts([], [short("a"), short("a")], null);
    expect(ids(result.items)).toEqual(["a"]);
  });
});

describe("afterPage", () => {
  it("recycles after two empty pages and gives up after five", () => {
    let paging = INITIAL_PAGING;
    paging = afterPage(paging, 0);
    expect(paging.recycle).toBe(false);
    paging = afterPage(paging, 0);
    expect(paging.recycle).toBe(true);
    paging = afterPage(afterPage(afterPage(paging, 0), 0), 0);
    expect(paging.exhausted).toBe(true);
  });

  it("resets the empty count once a page brings something, but keeps recycling", () => {
    const paging = afterPage(afterPage(afterPage(INITIAL_PAGING, 0), 0), 3);
    expect(paging).toEqual({ emptyPages: 0, recycle: true, exhausted: false });
  });
});

describe("needsMore", () => {
  const base = { paging: INITIAL_PAGING, hasMore: true };

  it("fills a short list and loads ahead near its end", () => {
    expect(needsMore({ ...base, activeIndex: 0, count: 6 })).toBe(true);
    expect(needsMore({ ...base, activeIndex: 2, count: 20 })).toBe(false);
    expect(needsMore({ ...base, activeIndex: 16, count: 20 })).toBe(true);
  });

  it("stops when the server has nothing more or the feed gave up", () => {
    expect(
      needsMore({ ...base, hasMore: false, activeIndex: 0, count: 0 }),
    ).toBe(false);
    expect(
      needsMore({
        ...base,
        paging: { ...INITIAL_PAGING, exhausted: true },
        activeIndex: 0,
        count: 0,
      }),
    ).toBe(false);
  });
});

describe("activeIndexFromScroll", () => {
  it("snaps to the nearest slide within the list", () => {
    expect(activeIndexFromScroll(0, 800, 5)).toBe(0);
    expect(activeIndexFromScroll(1300, 800, 5)).toBe(2);
    expect(activeIndexFromScroll(99_999, 800, 5)).toBe(4);
    expect(activeIndexFromScroll(400, 0, 5)).toBe(0);
  });
});

describe("shortSlot", () => {
  it("gives the previous, active and next shorts their own engines", () => {
    const slots = [4, 5, 6].map((index) =>
      shortSlot(index, 5, SHORTS_POOL_SIZE),
    );
    expect(slots).toEqual([
      { engine: 1, role: "previous" },
      { engine: 2, role: "active" },
      { engine: 0, role: "next" },
    ]);
    expect(shortSlot(7, 5, SHORTS_POOL_SIZE)).toBeNull();
    expect(shortSlot(3, 5, SHORTS_POOL_SIZE)).toBeNull();
  });

  it("keeps the next short's engine when it becomes active", () => {
    const next = shortSlot(6, 5, SHORTS_POOL_SIZE);
    const active = shortSlot(6, 6, SHORTS_POOL_SIZE);
    expect(active?.engine).toBe(next?.engine);
  });

  it("plays only the active short with a pool of one", () => {
    expect(shortSlot(5, 5, 1)).toEqual({ engine: 0, role: "active" });
    expect(shortSlot(6, 5, 1)).toBeNull();
  });
});

describe("shortsCommandForKey", () => {
  const key = (k: string, modifiers = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...modifiers,
  });

  it("browses with the arrows and toggles with space, k and m", () => {
    expect(shortsCommandForKey(key("ArrowDown"))).toBe("next");
    expect(shortsCommandForKey(key("ArrowUp"))).toBe("previous");
    expect(shortsCommandForKey(key(" "))).toBe("toggle-play");
    expect(shortsCommandForKey(key("K"))).toBe("toggle-play");
    expect(shortsCommandForKey(key("m"))).toBe("toggle-mute");
    expect(shortsCommandForKey(key("x"))).toBeNull();
  });

  it("leaves browser shortcuts alone", () => {
    expect(shortsCommandForKey(key("ArrowDown", { altKey: true }))).toBeNull();
  });
});
