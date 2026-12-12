import { describe, expect, it } from "vitest";
import {
  interactions,
  playlistItems,
  playlists,
  users,
} from "@/server/db/schema";
import {
  applyVideoTitle,
  untitledVideoIds,
} from "@/server/takeout/title-backfill";
import { createTestDb } from "@/test/db";

function setup() {
  const { db, sqlite } = createTestDb();
  const [owner, other] = ["owner@example.com", "other@example.com"].map(
    (email) =>
      db
        .insert(users)
        .values({ email, passwordHash: "x", createdAt: 1, updatedAt: 1 })
        .returning({ id: users.id })
        .get().id,
  ) as [number, number];
  for (const userId of [owner, other]) {
    const playlistId = db
      .insert(playlists)
      .values({ userId, name: "Mix", createdAt: 1, updatedAt: 1 })
      .returning({ id: playlists.id })
      .get().id;
    db.insert(playlistItems)
      .values([
        { playlistId, videoId: "aaaaaaaaaaa", addedAt: 1 },
        {
          playlistId,
          videoId: "bbbbbbbbbbb",
          videoTitle: "Known",
          addedAt: 1,
        },
      ])
      .run();
    db.insert(interactions)
      .values({ userId, videoId: "ccccccccccc", type: "save", createdAt: 1 })
      .run();
  }
  return { db, sqlite, owner, other };
}

describe("title backfill", () => {
  it("lists the videos still without a title", () => {
    const { db, sqlite, owner } = setup();
    expect(untitledVideoIds(db, owner).sort()).toEqual([
      "aaaaaaaaaaa",
      "ccccccccccc",
    ]);
    sqlite.close();
  });

  it("titles the user's rows only, keeping known channels", () => {
    const { db, sqlite, owner, other } = setup();
    applyVideoTitle(db, owner, "aaaaaaaaaaa", {
      title: "Found",
      channelName: "Channel",
      channelId: "UCuAXFkgsw1L7xaCfnd5JJOw",
    });
    applyVideoTitle(db, owner, "ccccccccccc", { title: "Saved" });
    expect(untitledVideoIds(db, owner)).toEqual([]);
    expect(untitledVideoIds(db, other).sort()).toEqual([
      "aaaaaaaaaaa",
      "ccccccccccc",
    ]);
    const titled = db
      .select({
        videoTitle: playlistItems.videoTitle,
        channelName: playlistItems.channelName,
        channelId: playlistItems.channelId,
      })
      .from(playlistItems)
      .all()
      .filter((row) => row.videoTitle === "Found");
    expect(titled).toEqual([
      {
        videoTitle: "Found",
        channelName: "Channel",
        channelId: "UCuAXFkgsw1L7xaCfnd5JJOw",
      },
    ]);
    sqlite.close();
  });
});
