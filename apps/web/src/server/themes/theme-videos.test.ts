import { describe, expect, it } from "vitest";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { mergeThemeRow } from "@/server/themes/theme-videos";

function video(
  videoId: string,
  publishedAt: number,
  extra: Partial<UnifiedVideo> = {},
): UnifiedVideo {
  return { videoId, title: videoId, publishedAt, ...extra };
}

describe("mergeThemeRow", () => {
  it("takes a few videos per channel, then the newest overall", () => {
    const row = mergeThemeRow(
      [
        [video("a1", 100), video("a2", 90), video("a3", 80)],
        [video("b1", 95), video("b2", 50)],
        [video("c1", 10)],
      ],
      { perChannel: 2, limit: 4, exclude: new Set() },
    );
    expect(row.map((item) => item.videoId)).toEqual(["a1", "b1", "a2", "b2"]);
  });

  it("skips watched, repeated and upcoming videos without losing the channel's quota", () => {
    const row = mergeThemeRow(
      [
        [
          video("watched", 100),
          video("soon", 99, { isUpcoming: true }),
          video("a2", 90),
          video("a3", 80),
        ],
        [video("a2", 90), video("b1", 70)],
      ],
      { perChannel: 2, limit: 10, exclude: new Set(["watched"]) },
    );
    expect(row.map((item) => item.videoId)).toEqual(["a2", "a3", "b1"]);
  });
});
