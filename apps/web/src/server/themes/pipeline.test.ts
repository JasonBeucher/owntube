import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  channelMeta,
  subscriptions,
  users,
  videoCache,
  watchHistory,
} from "@/server/db/schema";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import { channelCacheKey } from "@/server/services/proxy/cache";
import type { ThemeRunDetail } from "@/server/themes/activity";
import { runThemePass } from "@/server/themes/pipeline";
import {
  clearAiThemes,
  deleteTheme,
  listUserThemes,
  readChannelThemes,
  saveUserClassification,
} from "@/server/themes/store";
import { createTestDb } from "@/test/db";

type Channel = { id: string; name: string; titles: string[]; views: number };

const CHANNELS: Channel[] = [
  { id: "UCgotaga", name: "GOTAGA", titles: ["GTA 6", "LAN"], views: 5 },
  { id: "UCltt", name: "Linus Tech Tips", titles: ["RTX 5090"], views: 4 },
  {
    id: "UCsqueezie",
    name: "SQUEEZIE",
    titles: ["Le grand concours"],
    views: 3,
  },
  { id: "UCcuisine", name: "FastGoodCuisine", titles: ["Burger"], views: 0 },
];

const TAXONOMY = {
  themes: [
    { id: "jeux-video", name: "Jeux vidéo", examples: ["GOTAGA"] },
    { id: "high-tech", name: "High-tech", examples: ["Linus Tech Tips"] },
    { id: "divertissement", name: "Divertissement" },
  ],
};

const THEME_BY_CHANNEL: Record<string, unknown> = {
  GOTAGA: { theme: "jeux-video", theme2: "divertissement", confidence: 0.8 },
  "Linus Tech Tips": { theme: "high-tech", theme2: null, confidence: 0.95 },
  SQUEEZIE: { theme: "divertissement", theme2: null, confidence: 0.9 },
  FastGoodCuisine: { theme: "other", theme2: null, confidence: 0.3 },
};

function completion(payload: unknown): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(payload) } }],
    }),
    { status: 200 },
  );
}

/** Answers like the LLM would, from the prompt it receives. */
function fakeLlm(overrides: { classify?: (names: string[]) => unknown } = {}) {
  return async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      messages: { content: string }[];
    };
    const [system, user] = body.messages;
    if (system?.content.includes("Propose entre 10 et 16 thèmes")) {
      return completion(TAXONOMY);
    }
    const names = [...(user?.content ?? "").matchAll(/^c\d+ — (.+)$/gm)].map(
      (match) => match[1] ?? "",
    );
    if (overrides.classify) return completion(overrides.classify(names));
    return completion(
      Object.fromEntries(
        names.map((name, index) => [`c${index + 1}`, THEME_BY_CHANNEL[name]]),
      ),
    );
  };
}

function seed() {
  const { db, sqlite } = createTestDb();
  const now = Math.floor(Date.now() / 1000);
  const user = db
    .insert(users)
    .values({
      email: "themes@example.com",
      passwordHash: "x",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: users.id })
    .get();
  for (const channel of CHANNELS) {
    db.insert(subscriptions)
      .values({ userId: user.id, channelId: channel.id, subscribedAt: now })
      .run();
    db.insert(channelMeta)
      .values({
        channelId: channel.id,
        channelName: channel.name,
        updatedAt: now,
      })
      .run();
    db.insert(videoCache)
      .values({
        cacheKey: channelCacheKey({ channelId: channel.id }),
        source: "piped",
        kind: "channel",
        payloadJson: JSON.stringify({
          channelId: channel.id,
          name: channel.name,
          description: "",
          videos: channel.titles.map((title, index) => ({
            videoId: `${channel.id}-${index}`,
            title,
          })),
          sourceUsed: "piped",
        }),
        fetchedAt: now,
        expiresAt: now + 60,
      })
      .run();
    for (let index = 0; index < channel.views; index++) {
      db.insert(watchHistory)
        .values({
          userId: user.id,
          videoId: `${channel.id}-watched-${index}`,
          channelId: channel.id,
          startedAt: now - index * 86_400,
          createdAt: now,
        })
        .run();
    }
  }
  return { db, sqlite, userId: user.id };
}

describe("runThemePass", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubGlobal("fetch", vi.fn(fakeLlm()));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("creates themes, then classifies every subscription", async () => {
    const { db, sqlite, userId } = seed();
    const details: ThemeRunDetail[] = [];
    const result = await runThemePass(db, userId, {
      onDetails: (batch) => details.push(...batch),
    });
    expect(result).toMatchObject({ classified: 4, themesAdded: 3 });
    expect(details.filter((detail) => detail.type === "theme")).toHaveLength(3);
    expect(details).toContainEqual({
      type: "channel",
      channel: "GOTAGA",
      theme: "Jeux vidéo",
      secondary: "Divertissement",
      confidence: 0.8,
      phase: "classify",
    });

    const themes = listUserThemes(db, userId);
    expect(
      themes.map((theme) => [theme.slug, theme.name, theme.source]),
    ).toEqual([
      ["jeux-video", "Jeux vidéo", "ai"],
      ["high-tech", "High-tech", "ai"],
      ["divertissement", "Divertissement", "ai"],
    ]);
    const idBySlug = new Map(themes.map((theme) => [theme.slug, theme.id]));
    const rows = new Map(
      readChannelThemes(db, userId).map((row) => [row.channelId, row]),
    );
    expect(rows.get("UCgotaga")).toMatchObject({
      themeId: idBySlug.get("jeux-video"),
      secondaryThemeId: idBySlug.get("divertissement"),
      confidence: 0.8,
      source: "ai",
      context: "cache",
    });
    expect(rows.get("UCcuisine")).toMatchObject({
      themeId: null,
      confidence: 0.3,
    });
    sqlite.close();
  });

  it("only classifies new subscriptions on the next pass", async () => {
    const { db, sqlite, userId } = seed();
    await runThemePass(db, userId);
    vi.mocked(fetch).mockClear();
    const result = await runThemePass(db, userId);
    expect(result.classified).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
    sqlite.close();
  });

  it("keeps the user's corrections through a rebuild", async () => {
    const { db, sqlite, userId } = seed();
    await runThemePass(db, userId);
    const tech = listUserThemes(db, userId).find(
      (theme) => theme.slug === "high-tech",
    );
    saveUserClassification(db, userId, "UCsqueezie", tech?.id ?? null, null);

    clearAiThemes(db, userId);
    expect(listUserThemes(db, userId).map((theme) => theme.slug)).toEqual([
      "high-tech",
    ]);
    await runThemePass(db, userId, { rebuild: true });

    const rows = new Map(
      readChannelThemes(db, userId).map((row) => [row.channelId, row]),
    );
    expect(rows.get("UCsqueezie")).toMatchObject({
      themeId: tech?.id,
      source: "user",
    });
    expect(
      listUserThemes(db, userId)
        .map((theme) => theme.slug)
        .sort(),
    ).toEqual(["divertissement", "high-tech", "jeux-video"]);
    sqlite.close();
  });

  it("keeps going when the user deletes a theme during the pass", async () => {
    const { db, sqlite, userId } = seed();
    vi.mocked(fetch).mockImplementation(
      fakeLlm({
        classify: (names) => {
          const fun = listUserThemes(db, userId).find(
            (theme) => theme.slug === "divertissement",
          );
          if (fun) deleteTheme(db, userId, fun.id);
          return Object.fromEntries(
            names.map((name, index) => [
              `c${index + 1}`,
              THEME_BY_CHANNEL[name],
            ]),
          );
        },
      }),
    );
    const result = await runThemePass(db, userId);
    expect(result.classified).toBe(4);
    const rows = new Map(
      readChannelThemes(db, userId).map((row) => [row.channelId, row]),
    );
    expect(rows.get("UCsqueezie")).toMatchObject({ themeId: null });
    expect(rows.get("UCgotaga")).toMatchObject({ secondaryThemeId: null });
    sqlite.close();
  });

  it("leaves channels without an answer for a later pass", async () => {
    const { db, sqlite, userId } = seed();
    vi.mocked(fetch).mockImplementation(
      fakeLlm({ classify: () => ({ c1: THEME_BY_CHANNEL.GOTAGA }) }),
    );
    const result = await runThemePass(db, userId);
    expect(result.classified).toBe(1);
    expect(result.skippedChannelIds).toHaveLength(3);
    expect(readChannelThemes(db, userId)).toHaveLength(1);
    sqlite.close();
  });

  it("stops when the LLM is unreachable", async () => {
    const { db, sqlite, userId } = seed();
    vi.mocked(fetch).mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(runThemePass(db, userId)).rejects.toBeInstanceOf(
      LlmUnavailableError,
    );
    expect(listUserThemes(db, userId)).toEqual([]);
    sqlite.close();
  });
});
