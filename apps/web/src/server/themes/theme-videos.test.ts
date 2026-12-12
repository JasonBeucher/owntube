import { describe, expect, it } from "vitest";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { mergeThemeRow } from "@/server/themes/theme-videos";

const NOW = 1_800_000_000;
const HOUR = 3600;

function video(
  videoId: string,
  publishedAt: number,
  extra: Partial<UnifiedVideo> = {},
): UnifiedVideo {
  return { videoId, title: videoId, publishedAt, ...extra };
}

function channel(videos: UnifiedVideo[], weight = 0) {
  return { weight, videos };
}

const NEWEST = { order: "newest", nowSec: NOW } as const;
const WEIGHTED = { order: "weighted", nowSec: NOW } as const;

describe("mergeThemeRow", () => {
  it("takes a few videos per channel, then the newest overall", () => {
    const row = mergeThemeRow(
      [
        channel([video("a1", 100), video("a2", 90), video("a3", 80)]),
        channel([video("b1", 95), video("b2", 50)]),
        channel([video("c1", 10)]),
      ],
      { perChannel: 2, limit: 4, exclude: new Set(), ...NEWEST },
    );
    expect(row.map((item) => item.videoId)).toEqual(["a1", "b1", "a2", "b2"]);
  });

  it("skips watched, repeated and upcoming videos without losing the channel's quota", () => {
    const row = mergeThemeRow(
      [
        channel([
          video("watched", 100),
          video("soon", 99, { isUpcoming: true }),
          video("a2", 90),
          video("a3", 80),
        ]),
        channel([video("a2", 90), video("b1", 70)]),
      ],
      { perChannel: 2, limit: 10, exclude: new Set(["watched"]), ...NEWEST },
    );
    expect(row.map((item) => item.videoId)).toEqual(["a2", "a3", "b1"]);
  });

  it("puts a favourite channel's video of yesterday before a fresh one from a channel never watched", () => {
    const row = mergeThemeRow(
      [
        channel([video("unknown", NOW - HOUR)], 0),
        channel([video("favourite", NOW - 24 * HOUR)], 50),
      ],
      { perChannel: 2, limit: 10, exclude: new Set(), ...WEIGHTED },
    );
    expect(row.map((item) => item.videoId)).toEqual(["favourite", "unknown"]);
  });

  it("does not let a favourite's old videos pass fresh ones", () => {
    const row = mergeThemeRow(
      [
        channel([video("favourite-old", NOW - 14 * 24 * HOUR)], 50),
        channel([video("fresh", NOW - 2 * HOUR)], 2),
      ],
      { perChannel: 2, limit: 10, exclude: new Set(), ...WEIGHTED },
    );
    expect(row.map((item) => item.videoId)).toEqual(["fresh", "favourite-old"]);
  });

  it("puts other channels between two videos of the same favourite", () => {
    const row = mergeThemeRow(
      [
        channel(
          [video("fav-1", NOW - HOUR), video("fav-2", NOW - 2 * HOUR)],
          50,
        ),
        channel([video("other", NOW - 12 * HOUR)], 20),
      ],
      { perChannel: 2, limit: 10, exclude: new Set(), ...WEIGHTED },
    );
    expect(row.map((item) => item.videoId)).toEqual([
      "fav-1",
      "other",
      "fav-2",
    ]);
  });
});
