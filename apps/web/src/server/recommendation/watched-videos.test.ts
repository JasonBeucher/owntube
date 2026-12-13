import { describe, expect, it } from "vitest";
import { users, watchHistory } from "@/server/db/schema";
import {
  allWatchedVideoIds,
  loadWatchedVideoIdsForRecommendations,
  watchedVideoIds,
} from "@/server/recommendation/watched-videos";
import { createTestDb } from "@/test/db";

describe("loadWatchedVideoIdsForRecommendations", () => {
  it("returns all non-deleted watch history video ids", () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "watched-shorts@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    db.insert(watchHistory)
      .values({
        userId: user.id,
        videoId: "dQw4w9WgXcQ",
        channelId: "UC1",
        startedAt: now - 400 * 24 * 3600,
        durationWatched: 45,
        completed: 1,
        isDeleted: 0,
        createdAt: now,
      })
      .run();

    const watched = loadWatchedVideoIdsForRecommendations(db, user.id);
    expect(watched.has("dQw4w9WgXcQ")).toBe(true);
    sqlite.close();
  });
});

describe("watchedVideoIds", () => {
  it("finds the watched candidates anywhere in a large history", () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const [viewer, other] = ["viewer", "other"].map(
      (name) =>
        db
          .insert(users)
          .values({
            email: `${name}@example.com`,
            passwordHash: "x",
            createdAt: now,
            updatedAt: now,
          })
          .returning({ id: users.id })
          .get().id,
    ) as [number, number];
    const videoId = (index: number) => `v${String(index).padStart(10, "0")}`;
    const rows = Array.from({ length: 12_000 }, (_, index) => ({
      userId: viewer,
      videoId: videoId(index),
      channelId: "UC1",
      startedAt: now - index,
      isDeleted: index === 5 ? 1 : 0,
      createdAt: now,
    }));
    for (let start = 0; start < rows.length; start += 500) {
      db.insert(watchHistory)
        .values(rows.slice(start, start + 500))
        .run();
    }
    db.insert(watchHistory)
      .values({
        userId: other,
        videoId: "otherUser01",
        channelId: "UC1",
        startedAt: now,
        createdAt: now,
      })
      .run();

    const candidates = [
      ...Array.from({ length: 600 }, (_, index) => `unseen${index}`),
      videoId(0),
      videoId(5),
      videoId(11_999),
      "otherUser01",
    ];
    expect(watchedVideoIds(db, viewer, candidates)).toEqual(
      new Set([videoId(0), videoId(11_999)]),
    );
    const all = allWatchedVideoIds(db, viewer);
    expect(all.size).toBe(11_999);
    expect(all.has(videoId(11_999))).toBe(true);
    sqlite.close();
  });
});
