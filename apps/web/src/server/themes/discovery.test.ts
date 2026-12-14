import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subscriptions, users, watchHistory } from "@/server/db/schema";
import { searchVideos } from "@/server/services/proxy";
import {
  buildDiscoveryRow,
  clearDiscoverySearches,
} from "@/server/themes/discovery";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";
import { insertThemes, saveAiClassification } from "@/server/themes/store";
import { createTestDb } from "@/test/db";

vi.mock("@/server/services/proxy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/services/proxy")>()),
  searchVideos: vi.fn(),
}));

const NOW = Math.floor(Date.now() / 1000);

function seed() {
  const { db, sqlite } = createTestDb();
  const user = db
    .insert(users)
    .values({
      email: "discovery@example.com",
      passwordHash: "x",
      createdAt: NOW,
      updatedAt: NOW,
    })
    .returning({ id: users.id })
    .get();
  clearThemeRowsCache(user.id);
  const themes = insertThemes(
    db,
    user.id,
    ["Jeux vidéo", "High-tech", "Cuisine"].map((name, index) => ({
      slug: `t${index}`,
      name,
      description: "",
      examples: [],
    })),
    "ai",
  );
  themes.forEach((theme, index) => {
    const channelId = `UCknown${index}`;
    db.insert(subscriptions)
      .values({ userId: user.id, channelId, subscribedAt: NOW })
      .run();
    db.insert(watchHistory)
      .values({
        userId: user.id,
        videoId: `seen${index}`,
        channelId,
        startedAt: NOW - index * 3600,
        durationWatched: 600,
        createdAt: NOW,
      })
      .run();
    saveAiClassification(db, user.id, channelId, {
      themeId: theme.id,
      secondaryThemeId: null,
      confidence: 0.9,
      context: "cache",
    });
  });
  return { db, sqlite, userId: user.id };
}

describe("buildDiscoveryRow", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  searches: [
                    { query: "restauration de consoles", theme: "t0" },
                    { query: "cuisine japonaise", theme: "t2" },
                  ],
                }),
              },
            },
          ],
        }),
      ),
    );
    vi.mocked(searchVideos).mockImplementation(async (_db, input) => ({
      sourceUsed: "invidious",
      videos:
        input.q === "restauration de consoles"
          ? [
              { videoId: "k1", title: "Known", channelId: "UCknown0" },
              {
                videoId: "n1",
                title: "Une Game Boy",
                channelId: "UCnew1",
                durationSeconds: 900,
              },
            ]
          : [
              {
                videoId: "n2",
                title: "Ramen maison",
                channelId: "UCnew2",
                durationSeconds: 700,
              },
              {
                videoId: "s1",
                title: "Short",
                channelId: "UCnew3",
                durationSeconds: 40,
              },
            ],
    }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.mocked(searchVideos).mockReset();
  });

  it("asks the LLM in the background, then keeps videos from unknown channels", async () => {
    const { db, sqlite, userId } = seed();
    expect(await buildDiscoveryRow(db, userId, 16)).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);

    let videos: Awaited<ReturnType<typeof buildDiscoveryRow>> = [];
    await vi.waitFor(async () => {
      videos = await buildDiscoveryRow(db, userId, 16);
      expect(videos.length).toBeGreaterThan(0);
    });
    expect(
      videos.map((video) => [video.videoId, video.recommendationReason]),
    ).toEqual([
      ["n1", { kind: "discovery", terms: ["restauration de consoles"] }],
      ["n2", { kind: "discovery", terms: ["cuisine japonaise"] }],
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);

    clearDiscoverySearches(db, userId);
    sqlite.close();
  });

  it("shows nothing without a local LLM", async () => {
    const { db, sqlite, userId } = seed();
    vi.stubEnv("LLM_BASE_URL", "disabled");
    expect(await buildDiscoveryRow(db, userId, 16)).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    sqlite.close();
  });
});
