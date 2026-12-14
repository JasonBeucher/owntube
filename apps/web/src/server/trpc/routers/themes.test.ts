import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  channelMeta,
  subscriptions,
  users,
  watchHistory,
} from "@/server/db/schema";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";
import {
  insertThemes,
  readChannelThemes,
  saveAiClassification,
} from "@/server/themes/store";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

const NOW = Math.floor(Date.now() / 1000);

function rssEntry(
  videoId: string,
  channelName: string,
  ageDays: number,
  short = false,
) {
  const published = new Date((NOW - ageDays * 86_400) * 1000).toISOString();
  const link = short
    ? `https://www.youtube.com/shorts/${videoId}`
    : `https://www.youtube.com/watch?v=${videoId}`;
  return `<entry>
  <yt:videoId>${videoId}</yt:videoId>
  <title>${videoId} title</title>
  <link rel="alternate" href="${link}"/>
  <author><name>${channelName}</name></author>
  <published>${published}</published>
 </entry>`;
}

const FEEDS: Record<string, string> = {
  UCgame: [
    rssEntry("game-short", "Game", 0, true),
    rssEntry("game-new", "Game", 1),
    rssEntry("game-watched", "Game", 2),
    rssEntry("game-old", "Game", 3),
  ].join("\n"),
  UCtech: [rssEntry("tech-new", "Tech", 1)].join("\n"),
  UCcook: [rssEntry("cook-new", "Cook", 1)].join("\n"),
};

function fakeRss(url: RequestInfo | URL): Promise<Response> {
  const channelId = new URL(String(url)).searchParams.get("channel_id") ?? "";
  const entries = FEEDS[channelId];
  if (entries === undefined)
    return Promise.resolve(new Response("", { status: 404 }));
  return Promise.resolve(
    new Response(
      `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">${entries}</feed>`,
      { status: 200 },
    ),
  );
}

function seed() {
  const { db, sqlite } = createTestDb();
  const user = db
    .insert(users)
    .values({
      email: "themes-router@example.com",
      passwordHash: "x",
      createdAt: NOW,
      updatedAt: NOW,
    })
    .returning({ id: users.id })
    .get();
  clearThemeRowsCache(user.id);
  const channels = [
    ["UCgame", "Game", 6],
    ["UCtech", "Tech", 2],
    ["UCcook", "Cook", 0],
    ["UCnew", "New channel", 0],
  ] as const;
  for (const [channelIndex, [channelId, name, views]] of channels.entries()) {
    db.insert(subscriptions)
      .values({ userId: user.id, channelId, subscribedAt: NOW })
      .run();
    db.insert(channelMeta)
      .values({ channelId, channelName: name, updatedAt: NOW })
      .run();
    for (let index = 0; index < views; index++) {
      db.insert(watchHistory)
        .values({
          userId: user.id,
          videoId:
            index === 0 && channelId === "UCgame"
              ? "game-watched"
              : `${channelId}-seen-${index}`,
          channelId,
          // Ten minutes apart between channels: each watch lasts until the
          // next one starts.
          startedAt: NOW - index * 3600 - channelIndex * 600,
          durationWatched: 600,
          createdAt: NOW,
        })
        .run();
    }
  }
  const [gaming, tech, cooking] = insertThemes(
    db,
    user.id,
    [
      { slug: "jeux-video", name: "Jeux vidéo", description: "", examples: [] },
      { slug: "high-tech", name: "High-tech", description: "", examples: [] },
      { slug: "cuisine", name: "Cuisine", description: "", examples: [] },
    ],
    "ai",
  );
  const ids = {
    gaming: gaming?.id ?? 0,
    tech: tech?.id ?? 0,
    cooking: cooking?.id ?? 0,
  };
  const classify = (
    channelId: string,
    themeId: number | null,
    secondaryThemeId: number | null = null,
  ) =>
    saveAiClassification(db, user.id, channelId, {
      themeId,
      secondaryThemeId,
      confidence: 0.9,
      context: "cache",
    });
  classify("UCgame", ids.gaming, ids.tech);
  classify("UCtech", ids.tech);
  classify("UCcook", ids.cooking);
  classify("UCnew", null);
  const caller = appRouter.createCaller({ db, userId: user.id });
  return { db, sqlite, userId: user.id, caller, ids };
}

describe("themesRouter", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubGlobal("fetch", vi.fn(fakeRss));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("builds home rows from watched themes, without Shorts or watched videos", async () => {
    const { sqlite, caller } = seed();
    const result = await caller.themes.rows({ limitThemes: 6, perRow: 16 });
    expect(result.enabled).toBe(true);
    expect(
      result.rows.map((row) => [
        row.theme.name,
        row.videos.map((video) => video.videoId),
      ]),
    ).toEqual([
      ["Jeux vidéo", ["game-new", "game-old"]],
      // Same day for game-new and tech-new: the channel watched more comes first.
      ["High-tech", ["game-new", "tech-new", "game-old"]],
    ]);
    sqlite.close();
  });

  it("returns no rows when the LLM is not configured", async () => {
    const { sqlite, caller } = seed();
    vi.stubEnv("LLM_BASE_URL", "");
    expect(await caller.themes.rows({ limitThemes: 6, perRow: 16 })).toEqual({
      enabled: false,
      running: false,
      rows: [],
    });
    sqlite.close();
  });

  it("lists themes in home order with their counts", async () => {
    const { sqlite, caller, ids } = seed();
    await caller.themes.setHidden({ themeId: ids.tech, hidden: true });
    const list = await caller.themes.list();
    expect(
      list.themes.map((theme) => [
        theme.name,
        theme.channelCount,
        theme.secondaryCount,
        theme.hiddenOnHome,
        theme.source,
      ]),
    ).toEqual([
      ["Jeux vidéo", 1, 0, false, "ai"],
      ["High-tech", 1, 1, true, "user"],
      ["Cuisine", 1, 0, false, "ai"],
    ]);
    expect(list.otherCount).toBe(1);
    const rows = await caller.themes.rows({ limitThemes: 6, perRow: 16 });
    expect(rows.rows.map((row) => row.theme.name)).toEqual(["Jeux vidéo"]);
    sqlite.close();
  });

  it("keeps a channel the user placed by hand", async () => {
    const { db, sqlite, userId, caller, ids } = seed();
    await caller.themes.setChannelTheme({
      channelId: "UCcook",
      themeId: ids.tech,
      secondaryThemeId: ids.tech,
    });
    expect(
      saveAiClassification(db, userId, "UCcook", {
        themeId: ids.cooking,
        secondaryThemeId: null,
        confidence: 1,
        context: "cache",
      }),
    ).toBe(false);
    const row = readChannelThemes(db, userId).find(
      (item) => item.channelId === "UCcook",
    );
    expect(row).toMatchObject({
      themeId: ids.tech,
      secondaryThemeId: null,
      source: "user",
    });
    const tech = await caller.themes.channels({ themeId: ids.tech });
    expect(tech.map((channel) => [channel.channelId, channel.role])).toEqual([
      ["UCtech", "primary"],
      ["UCcook", "primary"],
      ["UCgame", "secondary"],
    ]);
    sqlite.close();
  });

  it("renames, moves, merges and deletes themes", async () => {
    const { sqlite, caller, ids } = seed();
    await expect(
      caller.themes.rename({ themeId: ids.cooking, name: "high tech" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await caller.themes.rename({
      themeId: ids.cooking,
      name: "  Cuisine  et recettes ",
    });

    await caller.themes.move({ themeId: ids.cooking, direction: "up" });
    let names = (await caller.themes.list()).themes.map((theme) => theme.name);
    expect(names).toEqual(["Jeux vidéo", "Cuisine et recettes", "High-tech"]);

    await caller.themes.merge({ fromId: ids.tech, intoId: ids.gaming });
    const gaming = await caller.themes.channels({ themeId: ids.gaming });
    expect(
      gaming.map((channel) => [channel.channelId, channel.secondaryThemeId]),
    ).toEqual([
      ["UCgame", null],
      ["UCtech", null],
    ]);

    await caller.themes.delete({ themeId: ids.cooking });
    names = (await caller.themes.list()).themes.map((theme) => theme.name);
    expect(names).toEqual(["Jeux vidéo"]);
    const other = await caller.themes.channels({ themeId: null });
    expect(other.map((channel) => channel.channelId).sort()).toEqual([
      "UCcook",
      "UCnew",
    ]);
    sqlite.close();
  });

  it("creates a theme and refuses to rebuild without an LLM", async () => {
    const { sqlite, caller } = seed();
    const created = await caller.themes.create({ name: "Musique" });
    expect(created.name).toBe("Musique");
    expect(
      (await caller.themes.list()).themes.map((theme) => theme.name),
    ).toContain("Musique");
    vi.stubEnv("LLM_BASE_URL", "disabled");
    await expect(caller.themes.rebuild()).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    sqlite.close();
  });
});
