import { describe, expect, it } from "vitest";
import { users, watchHistory } from "@/server/db/schema";
import {
  channelWatchWeights,
  nowUnix,
  watchedChannelIds,
} from "@/server/themes/store";
import { createTestDb } from "@/test/db";

describe("channelWatchWeights", () => {
  it("counts real watches, not Shorts swiped or videos skipped", () => {
    const { db } = createTestDb();
    const now = nowUnix();
    const user = db
      .insert(users)
      .values({
        email: "weights@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();
    // Takeout counts every entry as a full watch: only the next entry's
    // start tells how long it lasted.
    const watches: [string, number, number, number?][] = [
      ["UCswiped", 0, 899],
      ["UCswiped", 20, 899],
      ["UCswiped", 45, 899],
      ["UCreal", 70, 899],
      ["UCreal", 1200, 899],
      ["UCbrief", 2400, 60],
      ["UCshorts", 2700, 600, 1],
      ["UCreal", 4000, 899],
    ];
    for (const [index, [channelId, offset, seconds, isShort]] of [
      ...watches.entries(),
    ]) {
      db.insert(watchHistory)
        .values({
          userId: user.id,
          videoId: `v${index}`,
          channelId,
          startedAt: now - 5000 + offset,
          durationWatched: seconds,
          isShort: isShort ?? 0,
          createdAt: now,
        })
        .run();
    }

    const weights = channelWatchWeights(db, user.id, now);
    expect([...weights.keys()]).toEqual(["UCreal"]);
    // Three watches this month, barely decayed.
    expect(weights.get("UCreal")).toBeGreaterThan(2.8);
    expect(weights.get("UCreal")).toBeLessThanOrEqual(3);
    // Discover still treats every channel of the history as known.
    expect(watchedChannelIds(db, user.id)).toEqual(
      new Set(["UCswiped", "UCreal", "UCbrief", "UCshorts"]),
    );
  });
});
