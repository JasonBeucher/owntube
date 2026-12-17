import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users, watchHistory } from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

describe("historyRouter", () => {
  it("writes and lists history entries", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 42,
      completed: false,
    });
    const rows = await caller.history.list({ page: 1, pageSize: 20 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.videoId).toBe("dQw4w9WgXcQ");
    sqlite.close();
  });

  it("stores denormalized titles and matches them in search", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-search@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 42,
      completed: false,
      videoTitle: "Never Gonna Give You Up",
      channelName: "Rick Astley",
    });

    const byTitle = await caller.history.list({
      page: 1,
      pageSize: 20,
      q: "gonna give",
    });
    expect(byTitle).toHaveLength(1);
    expect(byTitle[0]?.videoTitle).toBe("Never Gonna Give You Up");
    expect(byTitle[0]?.channelName).toBe("Rick Astley");

    const byChannel = await caller.history.list({
      page: 1,
      pageSize: 20,
      q: "astley",
    });
    expect(byChannel).toHaveLength(1);

    const noMatch = await caller.history.list({
      page: 1,
      pageSize: 20,
      q: "unrelated query",
    });
    expect(noMatch).toHaveLength(0);
    sqlite.close();
  });

  it("stores videoDurationSeconds and max-merges it on the recent-watch path", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-duration@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const first = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 10,
      completed: false,
      videoDurationSeconds: 600,
    });
    // Same video within 30 min merges into the existing row; duration stays the max.
    const second = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 30,
      completed: false,
      videoDurationSeconds: 0,
    });
    expect(second).toEqual({ id: first.id, updated: true });

    const row = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.id, first.id))
      .get();
    expect(row?.durationWatched).toBe(30);
    expect(row?.videoDurationSeconds).toBe(600);
    expect(row?.completed).toBe(0);
    sqlite.close();
  });

  it("moves the resume position backwards when the viewer rewinds", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-resume@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const first = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 120,
      positionSeconds: 120,
      videoDurationSeconds: 600,
    });
    // Seeking back must move the resume point back, unlike durationWatched
    // which is a monotonically accumulating engagement signal.
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 140,
      positionSeconds: 30,
      videoDurationSeconds: 600,
    });

    const row = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.id, first.id))
      .get();
    expect(row?.positionSeconds).toBe(30);
    expect(row?.durationWatched).toBe(140);
    sqlite.close();
  });

  it("keeps the resume position when a later watch reports none", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-carry@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    // A TV watch two hours ago, outside the 30-minute merge window.
    const tvWatch = db
      .insert(watchHistory)
      .values({
        userId: user.id,
        videoId: "dQw4w9WgXcQ",
        channelId: "UC1",
        startedAt: now - 2 * 60 * 60,
        durationWatched: 300,
        positionSeconds: 300,
        videoDurationSeconds: 600,
        completed: 0,
        isDeleted: 0,
        isShort: 0,
        createdAt: now - 2 * 60 * 60,
      })
      .returning({ id: watchHistory.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    // The web tracker reports dwell time but no playback offset.
    const webWatch = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 5,
      videoDurationSeconds: 600,
    });
    expect(webWatch.updated).toBe(false);
    expect(webWatch.id).not.toBe(tvWatch.id);

    const [resume] = await caller.history.resumePositions({
      videoIds: ["dQw4w9WgXcQ"],
    });
    expect(resume?.positionSeconds).toBe(300);
    sqlite.close();
  });

  it("returns the newest resume position per video for a batch of ids", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-batch@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    // Two separate watches of the same video, plus one of another.
    db.insert(watchHistory)
      .values([
        {
          userId: user.id,
          videoId: "vid-a",
          channelId: "UC1",
          startedAt: now - 10_000,
          durationWatched: 50,
          positionSeconds: 50,
          videoDurationSeconds: 600,
          completed: 0,
          isDeleted: 0,
          isShort: 0,
          createdAt: now - 10_000,
        },
        {
          userId: user.id,
          videoId: "vid-a",
          channelId: "UC1",
          startedAt: now,
          durationWatched: 300,
          positionSeconds: 300,
          videoDurationSeconds: 600,
          completed: 0,
          isDeleted: 0,
          isShort: 0,
          createdAt: now,
        },
        {
          userId: user.id,
          videoId: "vid-b",
          channelId: "UC2",
          startedAt: now,
          durationWatched: 600,
          positionSeconds: 590,
          videoDurationSeconds: 600,
          completed: 1,
          isDeleted: 0,
          isShort: 0,
          createdAt: now,
        },
      ])
      .run();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const rows = await caller.history.resumePositions({
      videoIds: ["vid-a", "vid-b", "vid-missing"],
    });

    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.videoId === "vid-a")?.positionSeconds).toBe(300);
    expect(rows.find((r) => r.videoId === "vid-b")).toMatchObject({
      positionSeconds: 590,
      completed: true,
    });
    sqlite.close();
  });

  it("marks an unwatched video as completely watched", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "mark-watched-new@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const res = await caller.history.markWatched({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      videoDurationSeconds: 600,
      videoTitle: "Never Gonna Give You Up",
      channelName: "Rick Astley",
    });
    expect(res.updated).toBe(false);

    const row = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.id, res.id))
      .get();
    expect(row).toMatchObject({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 600,
      positionSeconds: 600,
      videoDurationSeconds: 600,
      completed: 1,
      videoTitle: "Never Gonna Give You Up",
      channelName: "Rick Astley",
    });

    const [resume] = await caller.history.resumePositions({
      videoIds: ["dQw4w9WgXcQ"],
    });
    expect(resume).toMatchObject({
      videoId: "dQw4w9WgXcQ",
      positionSeconds: 600,
      videoDurationSeconds: 600,
      completed: true,
    });
    sqlite.close();
  });

  it("completes an existing partial watch in place without duplicating it", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "mark-watched-existing@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const partial = db
      .insert(watchHistory)
      .values({
        userId: user.id,
        videoId: "dQw4w9WgXcQ",
        channelId: "unknown",
        startedAt: now - 3 * 60 * 60,
        durationWatched: 120,
        positionSeconds: 120,
        videoDurationSeconds: 600,
        completed: 0,
        isDeleted: 0,
        isShort: 0,
        createdAt: now - 3 * 60 * 60,
      })
      .returning({ id: watchHistory.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const res = await caller.history.markWatched({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      videoDurationSeconds: 0,
      videoTitle: "Never Gonna Give You Up",
      channelName: "Rick Astley",
    });
    expect(res).toEqual({ id: partial.id, updated: true });

    const allRows = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.userId, user.id))
      .all();
    expect(allRows).toHaveLength(1);
    expect(allRows[0]).toMatchObject({
      id: partial.id,
      channelId: "UC1",
      durationWatched: 600,
      positionSeconds: 600,
      videoDurationSeconds: 600,
      completed: 1,
      videoTitle: "Never Gonna Give You Up",
      channelName: "Rick Astley",
    });
    sqlite.close();
  });
});
