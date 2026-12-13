import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { TakeoutWatch } from "@/lib/takeout-history";
import {
  interactions,
  playlistItems,
  playlists,
  subscriptions,
  users,
  watchHistory,
} from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

function setup() {
  const { db, sqlite } = createTestDb();
  const ts = Math.floor(Date.now() / 1000);
  const user = db
    .insert(users)
    .values({
      email: "takeout@example.com",
      passwordHash: "x",
      createdAt: ts,
      updatedAt: ts,
    })
    .returning({ id: users.id })
    .get();
  const caller = appRouter.createCaller({ db, userId: user.id });
  return { db, sqlite, userId: user.id, caller };
}

const WATCHED_AT = Date.UTC(2026, 3, 26, 13, 15, 48) / 1000;

function watch(overrides: Partial<TakeoutWatch> = {}): TakeoutWatch {
  return {
    videoId: "ycj19tWO_I8",
    channelId: "UCYGjxo5ifuhnmvhPvCc3DJQ",
    videoTitle: "Rentguessr",
    channelName: "Wankil Studio",
    watchedAt: WATCHED_AT,
    ...overrides,
  };
}

describe("takeoutRouter.import", () => {
  it("adds watches with their title and channel, once", async () => {
    const { db, sqlite, caller } = setup();
    const first = await caller.takeout.import({
      mode: "merge",
      history: [watch(), watch({ videoId: "dQw4w9WgXcQ", channelId: null })],
    });
    expect(first.history).toEqual({ added: 2, updated: 0 });

    const again = await caller.takeout.import({
      mode: "merge",
      history: [watch()],
    });
    expect(again.history).toEqual({ added: 0, updated: 0 });

    const rows = db
      .select()
      .from(watchHistory)
      .orderBy(asc(watchHistory.videoId))
      .all();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      videoId: "dQw4w9WgXcQ",
      channelId: "unknown",
      completed: 1,
    });
    expect(rows[1]).toMatchObject({
      videoTitle: "Rentguessr",
      channelName: "Wankil Studio",
      startedAt: WATCHED_AT,
    });
    expect(rows[1]?.durationWatched).toBeGreaterThan(0);
    sqlite.close();
  });

  it("completes and moves watches an earlier import stored at local time", async () => {
    const { db, sqlite, userId, caller } = setup();
    const legacyWatchedAt = WATCHED_AT + 2 * 3600;
    db.insert(watchHistory)
      .values({
        userId,
        videoId: "ycj19tWO_I8",
        channelId: "unknown",
        startedAt: legacyWatchedAt,
        durationWatched: 900,
        completed: 1,
        createdAt: legacyWatchedAt,
      })
      .run();

    const result = await caller.takeout.import({
      mode: "merge",
      history: [watch({ legacyWatchedAt })],
    });
    expect(result.history).toEqual({ added: 0, updated: 1 });
    expect(db.select().from(watchHistory).all()).toEqual([
      expect.objectContaining({
        startedAt: WATCHED_AT,
        channelId: "UCYGjxo5ifuhnmvhPvCc3DJQ",
        videoTitle: "Rentguessr",
        channelName: "Wankil Studio",
        durationWatched: 900,
      }),
    ]);
    sqlite.close();
  });

  describe("watches an earlier import stored at its own export's offset", () => {
    const SUMMER_EXPORT_OFFSET = 2 * 3600;
    const WINTER_EXPORT_OFFSET = 3600;
    const videoIds = ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"];
    const watches = videoIds.map((videoId, index) =>
      watch({
        videoId,
        videoTitle: `Video ${index}`,
        watchedAt: WATCHED_AT - index * 86_400,
        legacyWatchedAt: WATCHED_AT - index * 86_400 + WINTER_EXPORT_OFFSET,
      }),
    );

    function storeSummerCopies(
      db: ReturnType<typeof setup>["db"],
      userId: number,
    ) {
      for (const { videoId, watchedAt } of watches) {
        const startedAt = watchedAt + SUMMER_EXPORT_OFFSET;
        db.insert(watchHistory)
          .values({
            userId,
            videoId,
            channelId: "unknown",
            startedAt,
            createdAt: startedAt,
          })
          .run();
      }
    }

    it("completes and moves them", async () => {
      const { db, sqlite, userId, caller } = setup();
      storeSummerCopies(db, userId);

      const result = await caller.takeout.import({
        mode: "merge",
        history: watches,
      });
      expect(result.history).toEqual({ added: 0, updated: 3 });
      const rows = db
        .select()
        .from(watchHistory)
        .orderBy(asc(watchHistory.videoId))
        .all();
      expect(
        rows.map(({ videoTitle, startedAt }) => ({ videoTitle, startedAt })),
      ).toEqual(
        watches.map(({ videoTitle, watchedAt }) => ({
          videoTitle,
          startedAt: watchedAt,
        })),
      );
      sqlite.close();
    });

    it("removes them when the watch is also stored at the right time", async () => {
      const { db, sqlite, userId, caller } = setup();
      storeSummerCopies(db, userId);
      for (const { videoId, videoTitle, watchedAt } of watches) {
        db.insert(watchHistory)
          .values({
            userId,
            videoId,
            channelId: "UCYGjxo5ifuhnmvhPvCc3DJQ",
            videoTitle,
            startedAt: watchedAt,
            createdAt: watchedAt,
          })
          .run();
      }

      const result = await caller.takeout.import({
        mode: "merge",
        history: watches,
      });
      expect(result.history).toEqual({ added: 0, updated: 3 });
      expect(
        db
          .select({ startedAt: watchHistory.startedAt })
          .from(watchHistory)
          .orderBy(asc(watchHistory.videoId))
          .all(),
      ).toEqual(watches.map(({ watchedAt }) => ({ startedAt: watchedAt })));
      sqlite.close();
    });

    it("keeps a rewatch at another gap", async () => {
      const { db, sqlite, userId, caller } = setup();
      storeSummerCopies(db, userId);
      const rewatchedAt = WATCHED_AT + 90 * 60;
      db.insert(watchHistory)
        .values({
          userId,
          videoId: "aaaaaaaaaaa",
          channelId: "unknown",
          startedAt: rewatchedAt,
          createdAt: rewatchedAt,
        })
        .run();

      await caller.takeout.import({ mode: "merge", history: watches });
      const rows = db
        .select({ startedAt: watchHistory.startedAt })
        .from(watchHistory)
        .where(eq(watchHistory.videoId, "aaaaaaaaaaa"))
        .orderBy(asc(watchHistory.startedAt))
        .all();
      expect(rows).toEqual([
        { startedAt: WATCHED_AT },
        { startedAt: rewatchedAt },
      ]);
      sqlite.close();
    });
  });

  it("replaces the history when asked", async () => {
    const { db, sqlite, userId, caller } = setup();
    db.insert(watchHistory)
      .values({
        userId,
        videoId: "zzzzzzzzzzz",
        channelId: "unknown",
        startedAt: 1,
        createdAt: 1,
      })
      .run();
    await caller.takeout.import({ mode: "replace", history: [watch()] });
    expect(
      db.select({ videoId: watchHistory.videoId }).from(watchHistory).all(),
    ).toEqual([{ videoId: "ycj19tWO_I8" }]);
    sqlite.close();
  });

  it("subscribes to valid channels it doesn't follow yet", async () => {
    const { db, sqlite, userId, caller } = setup();
    db.insert(subscriptions)
      .values({
        userId,
        channelId: "UC-1c7ebjoZoh1yTM6qL3R7g",
        subscribedAt: 1,
      })
      .run();
    const result = await caller.takeout.import({
      mode: "merge",
      subscriptions: [
        "UC-1c7ebjoZoh1yTM6qL3R7g",
        "UC-86WpU2f7J_es2gWJSuX-w",
        "not-a-channel",
      ],
    });
    expect(result.subscriptions).toEqual({ added: 1 });
    expect(db.select().from(subscriptions).all()).toHaveLength(2);
    sqlite.close();
  });

  it("creates playlists, adds to the one of the same name, and titles videos from the history", async () => {
    const { db, sqlite, userId, caller } = setup();
    const existing = db
      .insert(playlists)
      .values({ userId, name: "Mix", createdAt: 1, updatedAt: 1 })
      .returning({ id: playlists.id })
      .get();
    db.insert(playlistItems)
      .values({ playlistId: existing.id, videoId: "aaaaaaaaaaa", addedAt: 1 })
      .run();

    const result = await caller.takeout.import({
      mode: "merge",
      history: [watch()],
      playlists: [
        {
          name: "Mix",
          videos: [
            { videoId: "aaaaaaaaaaa", addedAt: 5 },
            { videoId: "ycj19tWO_I8", addedAt: 6 },
          ],
        },
        { name: "Road trip", videos: [{ videoId: "bbbbbbbbbbb", addedAt: 7 }] },
      ],
    });
    expect(result.playlists).toEqual({ created: 1, videosAdded: 2 });

    const names = db
      .select({ name: playlists.name, createdAt: playlists.createdAt })
      .from(playlists)
      .orderBy(asc(playlists.id))
      .all();
    expect(names).toEqual([
      { name: "Mix", createdAt: 1 },
      { name: "Road trip", createdAt: 7 },
    ]);
    const titled = db
      .select()
      .from(playlistItems)
      .where(eq(playlistItems.videoId, "ycj19tWO_I8"))
      .get();
    expect(titled).toMatchObject({
      videoTitle: "Rentguessr",
      channelName: "Wankil Studio",
      channelId: "UCYGjxo5ifuhnmvhPvCc3DJQ",
    });
    sqlite.close();
  });

  it("empties a playlist of the same name when replacing", async () => {
    const { db, sqlite, userId, caller } = setup();
    const existing = db
      .insert(playlists)
      .values({ userId, name: "Mix", createdAt: 1, updatedAt: 1 })
      .returning({ id: playlists.id })
      .get();
    db.insert(playlistItems)
      .values({ playlistId: existing.id, videoId: "aaaaaaaaaaa", addedAt: 1 })
      .run();
    await caller.takeout.import({
      mode: "replace",
      playlists: [
        { name: "Mix", videos: [{ videoId: "bbbbbbbbbbb", addedAt: 5 }] },
      ],
    });
    expect(
      db.select({ videoId: playlistItems.videoId }).from(playlistItems).all(),
    ).toEqual([{ videoId: "bbbbbbbbbbb" }]);
    sqlite.close();
  });

  it("saves Watch later videos once, and titles liked ones from the history", async () => {
    const { db, sqlite, userId, caller } = setup();
    db.insert(interactions)
      .values([
        { userId, videoId: "aaaaaaaaaaa", type: "save", createdAt: 1 },
        { userId, videoId: "ycj19tWO_I8", type: "like", createdAt: 1 },
      ])
      .run();
    const result = await caller.takeout.import({
      mode: "merge",
      history: [watch()],
      watchLater: [
        { videoId: "aaaaaaaaaaa", addedAt: 5 },
        { videoId: "bbbbbbbbbbb", addedAt: 6 },
      ],
    });
    expect(result.watchLater).toEqual({ added: 1 });
    const rows = db
      .select({
        videoId: interactions.videoId,
        type: interactions.type,
        videoTitle: interactions.videoTitle,
        createdAt: interactions.createdAt,
      })
      .from(interactions)
      .orderBy(asc(interactions.id))
      .all();
    expect(rows).toEqual([
      { videoId: "aaaaaaaaaaa", type: "save", videoTitle: null, createdAt: 1 },
      {
        videoId: "ycj19tWO_I8",
        type: "like",
        videoTitle: "Rentguessr",
        createdAt: 1,
      },
      { videoId: "bbbbbbbbbbb", type: "save", videoTitle: null, createdAt: 6 },
    ]);
    sqlite.close();
  });

  it("refuses malformed video ids", async () => {
    const { sqlite, caller } = setup();
    await expect(
      caller.takeout.import({
        mode: "merge",
        watchLater: [{ videoId: "bad id", addedAt: 1 }],
      }),
    ).rejects.toThrow();
    sqlite.close();
  });
});
