import { describe, expect, it } from "vitest";
import {
  decayedWatchWeight,
  pickHomeThemes,
  ROW_RECENCY_HALF_LIFE_HOURS,
  rankThemes,
  THEME_WEIGHT_HALF_LIFE_DAYS,
  themeRowScore,
  themeWeights,
  WATCH_BUCKET_SECONDS,
} from "@/server/themes/ranking";

const NOW = 1_800_000_000;

describe("decayedWatchWeight", () => {
  it("halves a watch every half-life", () => {
    const currentBucket = Math.floor(NOW / WATCH_BUCKET_SECONDS);
    const recent = decayedWatchWeight(
      [{ bucket: currentBucket, count: 10 }],
      NOW,
    );
    const halfLifeBuckets = Math.round(
      (THEME_WEIGHT_HALF_LIFE_DAYS * 86_400) / WATCH_BUCKET_SECONDS,
    );
    const old = decayedWatchWeight(
      [{ bucket: currentBucket - halfLifeBuckets, count: 10 }],
      NOW,
    );
    expect(recent).toBeGreaterThan(9);
    expect(old / recent).toBeCloseTo(0.5, 1);
  });
});

describe("themeRowScore", () => {
  const HOUR = 3600;

  it("halves a video's score every half-life", () => {
    const fresh = themeRowScore(5, NOW, NOW);
    const older = themeRowScore(
      5,
      NOW - ROW_RECENCY_HALF_LIFE_HOURS * HOUR,
      NOW,
    );
    expect(older / fresh).toBeCloseTo(0.5, 5);
  });

  it("gives the channels watched more a head start", () => {
    expect(themeRowScore(50, NOW, NOW)).toBeGreaterThan(
      themeRowScore(5, NOW, NOW),
    );
    expect(themeRowScore(5, NOW, NOW)).toBeGreaterThan(
      themeRowScore(0, NOW, NOW),
    );
    expect(themeRowScore(0, NOW, NOW)).toBe(1);
  });

  it("treats a future date as now and a missing one as last", () => {
    expect(themeRowScore(0, NOW + 10 * HOUR, NOW)).toBe(1);
    expect(themeRowScore(50, undefined, NOW)).toBe(0);
  });
});

describe("themeWeights", () => {
  it("adds channel weights, half for a secondary theme", () => {
    const weights = themeWeights(
      [
        { channelId: "a", themeId: 1, secondaryThemeId: 2 },
        { channelId: "b", themeId: 2, secondaryThemeId: null },
        { channelId: "c", themeId: null, secondaryThemeId: null },
        { channelId: "unwatched", themeId: 3, secondaryThemeId: null },
      ],
      new Map([
        ["a", 10],
        ["b", 4],
        ["c", 7],
      ]),
    );
    expect(weights).toEqual(
      new Map([
        [1, 10],
        [2, 9],
      ]),
    );
  });
});

describe("rankThemes and pickHomeThemes", () => {
  const theme = (
    id: number,
    name: string,
    position: number | null = null,
    hiddenOnHome = false,
  ) => ({ id, name, position, hiddenOnHome });

  it("orders by weight, with manual positions first", () => {
    const ranked = rankThemes(
      [theme(1, "Musique"), theme(2, "High-tech"), theme(3, "Cuisine", 0)],
      new Map([
        [1, 5],
        [2, 50],
      ]),
    );
    expect(ranked.map((item) => item.id)).toEqual([3, 2, 1]);
  });

  it("keeps hidden and never-watched themes off the home page", () => {
    const ranked = rankThemes(
      [
        theme(1, "Musique"),
        theme(2, "High-tech", null, true),
        theme(3, "Voyages"),
        theme(4, "Cuisine"),
      ],
      new Map([
        [1, 5],
        [2, 50],
        [4, 1],
      ]),
    );
    expect(pickHomeThemes(ranked, 6).map((item) => item.id)).toEqual([1, 4]);
    expect(pickHomeThemes(ranked, 1).map((item) => item.id)).toEqual([1]);
  });
});
