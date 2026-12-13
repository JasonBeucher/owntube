import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { themeRuns, users } from "@/server/db/schema";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import { chatJson } from "@/server/llm/client";
import {
  listThemeRuns,
  readThemeRunDetails,
  recordThemeRun,
  THEME_RUNS_KEPT,
} from "@/server/themes/activity";
import { nowUnix } from "@/server/themes/store";
import { createTestDb } from "@/test/db";

function seed() {
  const { db } = createTestDb();
  const now = nowUnix();
  const user = db
    .insert(users)
    .values({
      email: "activity@example.com",
      passwordHash: "x",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: users.id })
    .get();
  return { db, userId: user.id };
}

function answerWithTokens(promptTokens: number, completionTokens: number) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: '{"v1":"gaming"}' } }],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
      },
    }),
    { status: 200 },
  );
}

describe("recordThemeRun", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps what a pass did, and what the LLM answered for it", async () => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(answerWithTokens(2000, 2500))
        .mockResolvedValueOnce(answerWithTokens(1800, 2200)),
    );
    const { db, userId } = seed();
    const schema = z.record(z.string(), z.string());

    const value = await recordThemeRun(
      db,
      userId,
      "videos",
      "home",
      async (recorder) => {
        await chatJson([], schema, { purpose: "test" });
        recorder.addDetails([
          {
            type: "video",
            channel: "Inoxtag",
            title: "Fortnite",
            to: "Gaming",
          },
        ]);
        // A running pass shows its progress and what it has done so far.
        const [running] = listThemeRuns(db, userId);
        expect(running).toMatchObject({ status: "running", llm: { calls: 1 } });
        await chatJson([], schema, { purpose: "test" });
        return { value: "ok", summary: { sorted: 1, remaining: 0 } };
      },
    );

    expect(value).toBe("ok");
    const [run] = listThemeRuns(db, userId);
    expect(run).toMatchObject({
      kind: "videos",
      trigger: "home",
      status: "done",
      summary: { sorted: 1, remaining: 0 },
      llm: { calls: 2, promptTokens: 3800, completionTokens: 4700 },
      error: null,
    });
    expect(run?.finishedAt).not.toBeNull();
    expect(readThemeRunDetails(db, userId, run?.id ?? 0)).toEqual([
      { type: "video", channel: "Inoxtag", title: "Fortnite", to: "Gaming" },
    ]);
  });

  it("drops a pass that found nothing to do", async () => {
    const { db, userId } = seed();
    await recordThemeRun(db, userId, "videos", "home", async () => ({
      value: undefined,
      summary: { sorted: 0 },
    }));
    expect(listThemeRuns(db, userId)).toEqual([]);
  });

  it("keeps a pass the LLM did not answer, and rethrows", async () => {
    const { db, userId } = seed();
    await expect(
      recordThemeRun(db, userId, "channels", "subscription", async () => {
        throw new LlmUnavailableError("connection refused");
      }),
    ).rejects.toThrow("connection refused");
    expect(listThemeRuns(db, userId)).toMatchObject([
      { kind: "channels", status: "paused", error: "connection refused" },
    ]);
  });

  it("keeps the last passes only, newest first", async () => {
    const { db, userId } = seed();
    for (let index = 0; index < THEME_RUNS_KEPT + 2; index++) {
      await recordThemeRun(
        db,
        userId,
        "discovery",
        "daily",
        async (recorder) => {
          recorder.addDetails([
            { type: "search", query: `search ${index}`, theme: null },
          ]);
          return { value: undefined, summary: { searches: 1 } };
        },
      );
    }
    const runs = listThemeRuns(db, userId);
    expect(runs).toHaveLength(THEME_RUNS_KEPT);
    expect(readThemeRunDetails(db, userId, runs[0]?.id ?? 0)).toEqual([
      { type: "search", query: `search ${THEME_RUNS_KEPT + 1}`, theme: null },
    ]);
  });

  it("shows a pass left running by a restart as interrupted", () => {
    const { db, userId } = seed();
    db.insert(themeRuns)
      .values({
        userId,
        kind: "videos",
        trigger: "home",
        status: "running",
        startedAt: nowUnix() - 600,
      })
      .run();
    expect(listThemeRuns(db, userId)).toMatchObject([
      { status: "interrupted" },
    ]);
    expect(readThemeRunDetails(db, userId, 9999)).toBeNull();
  });
});
