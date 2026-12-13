import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { users, videoThemes } from "@/server/db/schema";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import {
  clearAiThemes,
  deleteTheme,
  insertThemes,
  mergeThemes,
  nowUnix,
} from "@/server/themes/store";
import {
  countPendingThemeVideos,
  pendingThemeVideos,
  pruneThemeVideos,
  rememberThemeVideos,
  resetNotedThemeVideos,
  saveVideoThemes,
  sortedVideoThemes,
  themesVersion,
  videosSortedInto,
} from "@/server/themes/video-themes";
import { createTestDb } from "@/test/db";

const DAY = 86_400;

function video(
  videoId: string,
  ageDays: number,
  extra: Partial<UnifiedVideo> = {},
): UnifiedVideo {
  return {
    videoId,
    title: videoId,
    channelId: "UCsqueezie",
    channelName: "SQUEEZIE",
    durationSeconds: 1200,
    publishedAt: nowUnix() - ageDays * DAY,
    ...extra,
  };
}

function seed() {
  const { db } = createTestDb();
  const now = nowUnix();
  const user = db
    .insert(users)
    .values({
      email: "videos@example.com",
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
        description: "Concepts",
        examples: [],
      },
      { slug: "gaming", name: "Gaming", description: "", examples: [] },
    ],
    "user",
  );
  if (!fun || !gaming) throw new Error("themes not created");
  return { db, userId: user.id, fun, gaming };
}

describe("video themes", () => {
  beforeEach(() => resetNotedThemeVideos());

  it("notes long videos only, once, and lists them newest first", () => {
    const { db, userId, fun, gaming } = seed();
    const noted = rememberThemeVideos(db, userId, [
      video("old", 5),
      video("new", 1),
      video("short", 1, { durationSeconds: 40 }),
      video("premiere", 0, { isUpcoming: true }),
      video("new", 1),
    ]);
    expect(noted).toBe(2);
    expect(rememberThemeVideos(db, userId, [video("new", 1)])).toBe(0);

    const version = themesVersion([fun, gaming]);
    expect(
      pendingThemeVideos(db, userId, version, 10).map((row) => row.videoId),
    ).toEqual(["new", "old"]);
    expect(countPendingThemeVideos(db, userId, version)).toBe(2);
  });

  it("stores the answers and serves the videos of a theme", () => {
    const { db, userId, fun, gaming } = seed();
    rememberThemeVideos(db, userId, [video("a", 3), video("b", 1)]);
    const version = themesVersion([fun, gaming]);
    saveVideoThemes(
      db,
      userId,
      [
        { videoId: "a", themeId: fun.id },
        { videoId: "b", themeId: null },
      ],
      version,
    );

    expect(countPendingThemeVideos(db, userId, version)).toBe(0);
    expect(sortedVideoThemes(db, userId, ["a", "b", "unknown"])).toEqual(
      new Map([
        ["a", fun.id],
        ["b", null],
      ]),
    );
    expect(
      videosSortedInto(db, userId, [fun.id, gaming.id]).map((row) => [
        row.themeId,
        row.video.videoId,
      ]),
    ).toEqual([[fun.id, "a"]]);
  });

  it("sorts recent videos again when the themes change, unsorted ones first", () => {
    const { db, userId, fun, gaming } = seed();
    rememberThemeVideos(db, userId, [
      video("recent", 2),
      video("old", 40),
      video("waiting", 30),
    ]);
    const before = themesVersion([fun, gaming]);
    saveVideoThemes(
      db,
      userId,
      [
        { videoId: "recent", themeId: fun.id },
        { videoId: "old", themeId: fun.id },
      ],
      before,
    );

    const after = themesVersion([
      { ...fun, description: "Concepts, pas de jeux vidéo" },
      gaming,
    ]);
    expect(after).not.toBe(before);
    expect(
      pendingThemeVideos(db, userId, after, 10).map((row) => row.videoId),
    ).toEqual(["waiting", "recent"]);
    // Until then, the old answer still places the video.
    expect(sortedVideoThemes(db, userId, ["recent"]).get("recent")).toBe(
      fun.id,
    );
  });

  it("keeps the sorted videos of a merged theme and sorts a deleted one's again", () => {
    const { db, userId, fun, gaming } = seed();
    // Old enough that an edit of the themes alone would not sort them again.
    rememberThemeVideos(db, userId, [video("a", 20), video("b", 21)]);
    saveVideoThemes(
      db,
      userId,
      [
        { videoId: "a", themeId: gaming.id },
        { videoId: "b", themeId: fun.id },
      ],
      themesVersion([fun, gaming]),
    );

    mergeThemes(db, userId, gaming.id, fun.id);
    expect(sortedVideoThemes(db, userId, ["a"]).get("a")).toBe(fun.id);

    deleteTheme(db, userId, fun.id);
    expect(sortedVideoThemes(db, userId, ["a", "b"]).size).toBe(0);
    expect(
      pendingThemeVideos(db, userId, themesVersion([gaming]), 10).map(
        (row) => row.videoId,
      ),
    ).toEqual(["a", "b"]);
  });

  it("sorts again the videos of the themes a rebuild clears", () => {
    const { db, userId, fun } = seed();
    const [aiTheme] = insertThemes(
      db,
      userId,
      [{ slug: "cuisine", name: "Cuisine", description: "", examples: [] }],
      "ai",
    );
    if (!aiTheme) throw new Error("theme not created");
    rememberThemeVideos(db, userId, [
      video("recipe", 20),
      video("concept", 20),
    ]);
    saveVideoThemes(
      db,
      userId,
      [
        { videoId: "recipe", themeId: aiTheme.id },
        { videoId: "concept", themeId: fun.id },
      ],
      "v1",
    );

    expect(clearAiThemes(db, userId)).toEqual({
      themesDeleted: 1,
      classificationsDeleted: 0,
    });
    expect(sortedVideoThemes(db, userId, ["recipe", "concept"])).toEqual(
      new Map([["concept", fun.id]]),
    );
  });

  it("prunes videos no source served for a month", () => {
    const { db, userId } = seed();
    rememberThemeVideos(db, userId, [video("stale", 60), video("fresh", 1)]);
    db.update(videoThemes)
      .set({ seenAt: nowUnix() - 31 * DAY })
      .where(eq(videoThemes.videoId, "stale"))
      .run();
    expect(pruneThemeVideos(db, userId)).toBe(1);
    expect(
      pendingThemeVideos(db, userId, "any", 10).map((row) => row.videoId),
    ).toEqual(["fresh"]);
  });
});
