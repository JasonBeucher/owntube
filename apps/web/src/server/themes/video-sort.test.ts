import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  channelMeta,
  subscriptions,
  themes,
  users,
  videoCache,
} from "@/server/db/schema";
import { channelCacheKey } from "@/server/services/proxy/cache";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import type { ThemeRunDetail } from "@/server/themes/activity";
import {
  insertThemes,
  nowUnix,
  saveAiClassification,
} from "@/server/themes/store";
import { resetVideoSortScans, runVideoSort } from "@/server/themes/video-sort";
import {
  countPendingThemeVideos,
  rememberThemeVideos,
  resetNotedThemeVideos,
  resortChannelVideos,
  sortedVideoThemes,
  themesVersion,
} from "@/server/themes/video-themes";
import { createTestDb } from "@/test/db";

const DAY = 86_400;

/** Theme the fake LLM gives each title; titles missing here get no answer. */
const ANSWERS: Record<string, string> = {
  "On a traversé l'Atlantique": "divertissement",
  "Fortnite avec les abonnés": "gaming",
  "GTA 6 en live": "gaming",
  "Recette du burger": "cuisine-inconnue",
  "Le grand quiz": "divertissement",
};

function completion(payload: unknown): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(payload) } }],
    }),
    { status: 200 },
  );
}

const prompts: { system: string; user: string }[] = [];

async function fakeLlm(_url: RequestInfo | URL, init?: RequestInit) {
  const body = JSON.parse(String(init?.body)) as {
    messages: { content: string }[];
  };
  const [system, user] = body.messages;
  prompts.push({ system: system?.content ?? "", user: user?.content ?? "" });
  const lines = [
    ...(user?.content ?? "").matchAll(/^(v\d+) — [^:]+ : (.+) \([^)]*\)$/gm),
  ];
  return completion(
    Object.fromEntries(
      lines.flatMap(([, key, title]) => {
        const answer = ANSWERS[title ?? ""];
        return answer ? [[key, answer]] : [];
      }),
    ),
  );
}

function video(
  videoId: string,
  title: string,
  ageDays: number,
  extra: Partial<UnifiedVideo> = {},
): UnifiedVideo {
  return {
    videoId,
    title,
    channelId: "UCinoxtag",
    channelName: "Inoxtag",
    durationSeconds: 1800,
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
      email: "sort@example.com",
      passwordHash: "x",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: users.id })
    .get();
  db.insert(subscriptions)
    .values({ userId: user.id, channelId: "UCinoxtag", subscribedAt: now })
    .run();
  db.insert(channelMeta)
    .values({ channelId: "UCinoxtag", channelName: "Inoxtag", updatedAt: now })
    .run();
  db.insert(videoCache)
    .values({
      cacheKey: channelCacheKey({ channelId: "UCinoxtag" }),
      source: "piped",
      kind: "channel",
      payloadJson: JSON.stringify({
        channelId: "UCinoxtag",
        name: "Inoxtag",
        description: "",
        videos: [
          video("atlantique", "On a traversé l'Atlantique", 2),
          video("fortnite", "Fortnite avec les abonnés", 1),
          video("live", "GTA 6 en live", 3, { isLive: true }),
          video("ancienne", "Le grand quiz", 90),
        ],
        sourceUsed: "piped",
      }),
      fetchedAt: now,
      expiresAt: now + 60,
    })
    .run();
  const [fun, gaming] = insertThemes(
    db,
    user.id,
    [
      {
        slug: "divertissement",
        name: "Divertissement",
        description: "Vidéos produites, pas de jeux vidéo",
        examples: ["SQUEEZIE"],
      },
      {
        slug: "gaming",
        name: "Gaming",
        description: "Jeux vidéo et streams",
        examples: ["Inoxtag"],
      },
    ],
    "ai",
  );
  if (!fun || !gaming) throw new Error("themes not created");
  return { db, userId: user.id, fun, gaming };
}

describe("runVideoSort", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubGlobal("fetch", vi.fn(fakeLlm));
    prompts.length = 0;
    resetNotedThemeVideos();
    resetVideoSortScans();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sorts each video of a channel on its own, from every source", async () => {
    const { db, userId, fun, gaming } = seed();
    rememberThemeVideos(db, userId, [
      video("burger", "Recette du burger", 1, {
        channelId: "UCcuisine",
        channelName: "FastGoodCuisine",
      }),
    ]);

    const details: ThemeRunDetail[] = [];
    const result = await runVideoSort(db, userId, {
      onDetails: (batch) => details.push(...batch),
    });
    expect(details).toContainEqual({
      type: "video",
      channel: "Inoxtag",
      title: "Fortnite avec les abonnés",
      to: "Gaming",
    });
    expect(details).toContainEqual({
      type: "video",
      channel: "FastGoodCuisine",
      title: "Recette du burger",
      to: null,
    });

    expect(result).toEqual({ sorted: 4, remaining: 0, skipped: 0 });
    expect(
      sortedVideoThemes(db, userId, [
        "atlantique",
        "fortnite",
        "live",
        "burger",
        "ancienne",
      ]),
    ).toEqual(
      new Map([
        ["atlantique", fun.id],
        ["fortnite", gaming.id],
        ["live", gaming.id],
        // A theme the user doesn't have is the "Other" group.
        ["burger", null],
      ]),
    );
  });

  it("describes the themes without their example channels", async () => {
    const { db, userId } = seed();
    await runVideoSort(db, userId);

    const [prompt] = prompts;
    expect(prompt?.system).toContain("Divertissement");
    expect(prompt?.system).toContain("pas de jeux vidéo");
    expect(prompt?.system).not.toContain("SQUEEZIE");
    expect(prompt?.user).toContain("Inoxtag : GTA 6 en live (en direct)");
    expect(prompt?.user).toContain(
      "Inoxtag : On a traversé l'Atlantique (30 min)",
    );
  });

  it("leaves a video the LLM skipped for a later run", async () => {
    const { db, userId, fun, gaming } = seed();
    rememberThemeVideos(db, userId, [
      video("mystere", "Une vidéo sans réponse", 0),
    ]);

    const details: ThemeRunDetail[] = [];
    const result = await runVideoSort(db, userId, {
      onDetails: (batch) => details.push(...batch),
    });
    // No answer: the video is listed without a theme.
    expect(details).toContainEqual({
      type: "video",
      channel: "Inoxtag",
      title: "Une vidéo sans réponse",
    });

    expect(result).toMatchObject({ sorted: 3, skipped: 1, remaining: 1 });
    expect(
      countPendingThemeVideos(db, userId, themesVersion([fun, gaming])),
    ).toBe(1);
  });

  it("reports the theme a video leaves when it is sorted again", async () => {
    const { db, userId, fun, gaming } = seed();
    await runVideoSort(db, userId);
    // The user edits a description: recent videos are sorted again.
    db.update(themes)
      .set({ description: "Jeux vidéo, streams et concepts de youtubeurs" })
      .where(eq(themes.id, gaming.id))
      .run();
    ANSWERS["On a traversé l'Atlantique"] = "gaming";
    try {
      const details: ThemeRunDetail[] = [];
      await runVideoSort(db, userId, {
        onDetails: (batch) => details.push(...batch),
      });
      expect(details).toContainEqual({
        type: "video",
        channel: "Inoxtag",
        title: "On a traversé l'Atlantique",
        from: fun.name,
        to: gaming.name,
      });
    } finally {
      ANSWERS["On a traversé l'Atlantique"] = "divertissement";
    }
  });

  it("tells the LLM which themes the channel is in", async () => {
    const { db, userId, gaming } = seed();
    saveAiClassification(db, userId, "UCinoxtag", {
      themeId: gaming.id,
      secondaryThemeId: null,
      confidence: 0.9,
      context: "cache",
    });
    await runVideoSort(db, userId);
    expect(prompts[0]?.user).toContain(
      "Inoxtag [gaming] : On a traversé l'Atlantique",
    );
  });

  it("sorts again the recent videos of a channel moved by hand", async () => {
    const { db, userId, fun, gaming } = seed();
    await runVideoSort(db, userId);
    const version = themesVersion([fun, gaming]);
    expect(countPendingThemeVideos(db, userId, version)).toBe(0);
    // Its videos go back in the queue and keep their theme meanwhile.
    expect(resortChannelVideos(db, userId, "UCinoxtag")).toBe(3);
    expect(countPendingThemeVideos(db, userId, version)).toBe(3);
    expect(sortedVideoThemes(db, userId, ["fortnite"]).get("fortnite")).toBe(
      gaming.id,
    );
  });

  it("does nothing without themes", async () => {
    const { db } = createTestDb();
    const now = nowUnix();
    const user = db
      .insert(users)
      .values({
        email: "empty@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();
    expect(await runVideoSort(db, user.id)).toEqual({
      sorted: 0,
      remaining: 0,
      skipped: 0,
    });
    expect(prompts).toHaveLength(0);
  });
});
