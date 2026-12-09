import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userProfile, users, watchHistory } from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

describe("settingsRouter", () => {
  it("updates and reads user settings", async () => {
    const { db, sqlite } = createTestDb();
    const ts = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "settings@example.com",
        passwordHash: "x",
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const initial = await caller.settings.get();
    expect(initial.visualTheme).toBe("day");

    const updated = await caller.settings.update({
      theme: "dark",
      visualTheme: "night",
      invidiousBaseUrl: "https://inv.example/",
    });
    expect(updated.theme).toBe("dark");
    expect(updated.visualTheme).toBe("night");
    expect(updated.invidiousBaseUrl).toBe("https://inv.example");
    expect(updated.invidiousBaseUrls).toEqual(["https://inv.example"]);

    const fetched = await caller.settings.get();
    expect(fetched.theme).toBe("dark");
    expect(fetched.visualTheme).toBe("night");
    expect(fetched.invidiousBaseUrl).toBe("https://inv.example");
    expect(fetched.invidiousBaseUrls).toEqual(["https://inv.example"]);
    expect(fetched.instanceSources.invidious.profileOverride).toBe(
      "https://inv.example",
    );
    expect(fetched.instanceSources.invidious.effectiveUrl).toBe(
      "https://inv.example",
    );
    expect(fetched.instanceSources.invidious.urls).toEqual([
      "https://inv.example",
    ]);

    const cleared = await caller.settings.clearCaches();
    expect(cleared.ok).toBe(true);
    expect(typeof cleared.clearedRows).toBe("number");

    sqlite.close();
  });

  it("keeps theme and visualTheme when a partial update omits them", async () => {
    const { db, sqlite } = createTestDb();
    const ts = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "partial@example.com",
        passwordHash: "x",
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.settings.update({ theme: "dark", visualTheme: "sunset" });
    const afterRegionOnly = await caller.settings.update({
      trendingRegion: "FR",
    });
    expect(afterRegionOnly.theme).toBe("dark");
    expect(afterRegionOnly.visualTheme).toBe("sunset");
    expect(afterRegionOnly.trendingRegion).toBe("FR");

    const afterThemeOnly = await caller.settings.update({ theme: "light" });
    expect(afterThemeOnly.visualTheme).toBe("sunset");

    sqlite.close();
  });

  it("rejects unknown skies on update but reads retired stored ones as day", async () => {
    const { db, sqlite } = createTestDb();
    const ts = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "legacy-sky@example.com",
        passwordHash: "x",
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.settings.update({ visualTheme: "night" });
    await expect(
      caller.settings.update({
        visualTheme: "terminal" as unknown as "night",
      }),
    ).rejects.toThrow();
    expect((await caller.settings.get()).visualTheme).toBe("night");

    db.update(userProfile)
      .set({ profileJson: JSON.stringify({ visualTheme: "terminal" }) })
      .where(eq(userProfile.userId, user.id))
      .run();
    expect((await caller.settings.get()).visualTheme).toBe("day");

    sqlite.close();
  });

  it("keeps resume position, duration and the Shorts flag through export and import", async () => {
    const { db, sqlite } = createTestDb();
    const ts = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "export@example.com",
        passwordHash: "x",
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: users.id })
      .get();
    db.insert(watchHistory)
      .values({
        userId: user.id,
        videoId: "vid00000001",
        channelId: "UCchannel",
        startedAt: ts,
        durationWatched: 120,
        positionSeconds: 300,
        videoDurationSeconds: 600,
        isShort: 1,
        createdAt: ts,
      })
      .run();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const exported = await caller.settings.exportData();
    await caller.settings.importData({
      replaceExisting: true,
      payloadJson: JSON.stringify(exported),
    });

    const [row] = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.userId, user.id))
      .all();
    expect(row?.positionSeconds).toBe(300);
    expect(row?.videoDurationSeconds).toBe(600);
    expect(row?.isShort).toBe(1);

    sqlite.close();
  });

  it("stores multiple source instances and validates preferred URLs", async () => {
    const { db, sqlite } = createTestDb();
    const ts = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "instances@example.com",
        passwordHash: "x",
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const updated = await caller.settings.update({
      pipedBaseUrls: [
        "https://one.example/",
        "https://one.example",
        "https://two.example",
      ],
      preferredPipedBaseUrl: "https://two.example",
    });

    expect(updated.pipedBaseUrls).toEqual([
      "https://one.example",
      "https://two.example",
    ]);
    expect(updated.preferredPipedBaseUrl).toBe("https://two.example");
    expect(updated.pipedBaseUrl).toBe("https://one.example");

    sqlite.close();
  });
});
