import { describe, expect, it } from "vitest";
import {
  subscriptions,
  users,
  videoCache,
  watchHistory,
} from "@/server/db/schema";
import { channelCacheKey } from "@/server/services/proxy/cache";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { upsertUserSettings } from "@/server/settings/profile";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";
import {
  insertThemes,
  nowUnix,
  saveUserClassification,
} from "@/server/themes/store";
import {
  buildThemeFeed,
  mergeThemeRow,
  mixSuggestions,
} from "@/server/themes/theme-videos";
import {
  rememberThemeVideos,
  resetNotedThemeVideos,
  saveVideoThemes,
  themesVersion,
} from "@/server/themes/video-themes";
import { createTestDb } from "@/test/db";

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
        channel([video("fresh", NOW - 2 * HOUR)], 10),
      ],
      { perChannel: 2, limit: 10, exclude: new Set(), ...WEIGHTED },
    );
    expect(row.map((item) => item.videoId)).toEqual(["fresh", "favourite-old"]);
  });

  it("fills with channels rarely watched only after the regular ones", () => {
    const row = mergeThemeRow(
      [
        channel([video("rare-fresh", NOW - HOUR)], 4),
        channel([video("regular-old", NOW - 14 * 24 * HOUR)], 8),
        channel([video("never", NOW - 2 * HOUR)], 0),
      ],
      { perChannel: 2, limit: 10, exclude: new Set(), ...WEIGHTED },
    );
    expect(row.map((item) => item.videoId)).toEqual([
      "regular-old",
      "rare-fresh",
      "never",
    ]);
    // The theme page keeps every channel by date.
    expect(
      mergeThemeRow(
        [
          channel([video("rare-fresh", NOW - HOUR)], 4),
          channel([video("regular-old", NOW - 14 * 24 * HOUR)], 8),
        ],
        { perChannel: 2, limit: 10, exclude: new Set(), ...NEWEST },
      ).map((item) => item.videoId),
    ).toEqual(["rare-fresh", "regular-old"]);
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

describe("mixSuggestions", () => {
  const own = ["a", "b", "c", "d", "e"].map((id, index) =>
    video(id, NOW - index * HOUR),
  );
  const suggestions = [video("s1", NOW - 30 * 60), video("s2", NOW - 10)];

  it("gives every fourth place of a weighted row to a suggestion", () => {
    expect(
      mixSuggestions(own, suggestions, 6, "weighted").map((v) => v.videoId),
    ).toEqual(["a", "b", "c", "s1", "d", "e"]);
  });

  it("fills a weighted row with suggestions when the user's videos run out", () => {
    expect(
      mixSuggestions(own.slice(0, 1), suggestions, 6, "weighted").map(
        (v) => v.videoId,
      ),
    ).toEqual(["a", "s1", "s2"]);
  });

  it("orders a newest row by date alone", () => {
    expect(
      mixSuggestions(own.slice(0, 2), suggestions, 3, "newest").map(
        (v) => v.videoId,
      ),
    ).toEqual(["a", "s2", "s1"]);
  });
});

describe("buildThemeFeed", () => {
  function longVideo(
    videoId: string,
    channelId: string,
    ageHours: number,
    extra: Partial<UnifiedVideo> = {},
  ): UnifiedVideo {
    return {
      videoId,
      title: videoId,
      channelId,
      channelName: channelId,
      durationSeconds: 900,
      publishedAt: nowUnix() - ageHours * HOUR,
      ...extra,
    };
  }

  function seedFeed() {
    const { db } = createTestDb();
    const now = nowUnix();
    const user = db
      .insert(users)
      .values({
        email: "rows@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();
    const [fun, gaming] = insertThemes(
      db,
      user.id,
      [
        {
          slug: "divertissement",
          name: "Divertissement",
          description: "",
          examples: [],
        },
        { slug: "gaming", name: "Gaming", description: "", examples: [] },
      ],
      "user",
    );
    if (!fun || !gaming) throw new Error("themes not created");
    const pages: Record<string, UnifiedVideo[]> = {
      UCsqueezie: [
        longVideo("concept", "UCsqueezie", 2),
        longVideo("gta", "UCsqueezie", 1),
      ],
      UCgotaga: [
        longVideo("irl", "UCgotaga", 3),
        longVideo("ranked", "UCgotaga", 4),
      ],
    };
    for (const [channelId, videos] of Object.entries(pages)) {
      db.insert(subscriptions)
        .values({ userId: user.id, channelId, subscribedAt: now })
        .run();
      db.insert(videoCache)
        .values({
          cacheKey: channelCacheKey({ channelId }),
          source: "piped",
          kind: "channel",
          payloadJson: JSON.stringify({
            channelId,
            name: channelId,
            description: "",
            videos,
            sourceUsed: "piped",
          }),
          fetchedAt: now,
          expiresAt: now + 60,
        })
        .run();
    }
    saveUserClassification(db, user.id, "UCsqueezie", fun.id, null);
    saveUserClassification(db, user.id, "UCgotaga", gaming.id, null);
    clearThemeRowsCache(user.id);
    resetNotedThemeVideos();
    return { db, userId: user.id, fun, gaming };
  }

  it("places each video where it was sorted and mixes in marked suggestions", async () => {
    const { db, userId, fun, gaming } = seedFeed();
    const recommended = longVideo("reco", "UCother", 5, {
      recommendationReason: { kind: "topic", terms: ["concept"] },
    });
    const subscribedPick = longVideo("irl", "UCgotaga", 3, {
      recommendationReason: { kind: "subscription", channelName: "UCgotaga" },
    });
    rememberThemeVideos(db, userId, [
      ...[
        longVideo("concept", "UCsqueezie", 2),
        longVideo("gta", "UCsqueezie", 1),
        longVideo("ranked", "UCgotaga", 4),
      ],
      subscribedPick,
      recommended,
    ]);
    const version = themesVersion([fun, gaming]);
    saveVideoThemes(
      db,
      userId,
      [
        { videoId: "gta", themeId: gaming.id },
        { videoId: "irl", themeId: fun.id },
        { videoId: "reco", themeId: fun.id },
      ],
      version,
    );

    const funFeed = await buildThemeFeed(db, userId, fun);
    expect(funFeed.map((v) => v.videoId)).toEqual(["concept", "irl", "reco"]);
    expect(funFeed.find((v) => v.videoId === "irl")?.recommendationReason).toBe(
      undefined,
    );
    expect(
      funFeed.find((v) => v.videoId === "reco")?.recommendationReason,
    ).toEqual({ kind: "topic", terms: ["concept"] });

    const gamingFeed = await buildThemeFeed(db, userId, gaming);
    expect(gamingFeed.map((v) => v.videoId)).toEqual(["gta", "ranked"]);
  });

  it("leaves out suggestions from blocked channels, watched videos and old ones", async () => {
    const { db, userId, fun } = seedFeed();
    rememberThemeVideos(db, userId, [
      longVideo("blocked", "UCblocked", 1),
      longVideo("seen", "UCother", 1),
      // A search brought back an episode from years ago.
      longVideo("old-episode", "UCpodcast", 6 * 365 * 24),
    ]);
    saveVideoThemes(
      db,
      userId,
      [
        { videoId: "blocked", themeId: fun.id },
        { videoId: "seen", themeId: fun.id },
        { videoId: "old-episode", themeId: fun.id },
      ],
      "v",
    );
    upsertUserSettings(db, userId, {
      blockedRecommendationChannels: ["UCblocked"],
    });
    db.insert(watchHistory)
      .values({
        userId,
        videoId: "seen",
        channelId: "UCother",
        startedAt: nowUnix(),
        createdAt: nowUnix(),
      })
      .run();

    const feed = await buildThemeFeed(db, userId, fun);
    expect(feed.map((v) => v.videoId)).toEqual(["gta", "concept"]);
  });
});
