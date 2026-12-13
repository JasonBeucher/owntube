import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppDb } from "@/server/db/client";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import { recordThemeRun } from "@/server/themes/activity";
import { runThemePass } from "@/server/themes/pipeline";
import {
  getThemeActivity,
  getThemePassStatus,
  getVideoSortStatus,
  isThemePassRunning,
  scheduleThemePass,
  scheduleVideoSort,
} from "@/server/themes/scheduler";
import { runVideoSort } from "@/server/themes/video-sort";

vi.mock("@/server/themes/pipeline", () => ({ runThemePass: vi.fn() }));
vi.mock("@/server/themes/video-sort", () => ({ runVideoSort: vi.fn() }));
// The passes' records are tested with a database in activity.test.ts.
vi.mock("@/server/themes/activity", () => ({
  recordThemeRun: vi.fn(
    async (
      _db: unknown,
      _userId: number,
      _kind: string,
      _trigger: string,
      work: (recorder: unknown) => Promise<{ value: unknown }>,
    ) =>
      (await work({ addDetails: () => undefined, setSummary: () => undefined }))
        .value,
  ),
}));

const db = {} as AppDb;
const NOTHING_DONE = {
  classified: 0,
  reclassified: 0,
  themesAdded: 0,
  skippedChannelIds: [],
};

const NOTHING_SORTED = { sorted: 0, remaining: 0, skipped: 0 };

async function settled(userId: number) {
  await vi.waitFor(() => expect(isThemePassRunning(userId)).toBe(false));
}

async function sortSettled(userId: number) {
  await vi.waitFor(() =>
    expect(getVideoSortStatus(userId).running).toBe(false),
  );
}

describe("scheduleThemePass", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(runThemePass).mockReset();
    vi.mocked(runVideoSort).mockReset();
  });

  it("does nothing without a configured LLM", () => {
    vi.stubEnv("LLM_BASE_URL", "");
    expect(scheduleThemePass(db, 101)).toBe(false);
    expect(runThemePass).not.toHaveBeenCalled();
  });

  it("waits after a pass that changed nothing, unless forced", async () => {
    vi.mocked(runThemePass).mockResolvedValue(NOTHING_DONE);
    expect(scheduleThemePass(db, 102)).toBe(true);
    await settled(102);
    expect(getThemePassStatus(102).state).toBe("idle");
    expect(scheduleThemePass(db, 102)).toBe(false);
    expect(scheduleThemePass(db, 102, { force: true })).toBe(true);
    await settled(102);
    expect(runThemePass).toHaveBeenCalledTimes(2);
  });

  it("keeps passing while there is work", async () => {
    vi.mocked(runThemePass).mockResolvedValue({
      ...NOTHING_DONE,
      classified: 20,
    });
    scheduleThemePass(db, 103);
    await settled(103);
    expect(scheduleThemePass(db, 103)).toBe(true);
    await settled(103);
  });

  it("pauses after an outage and skips channels the LLM left out", async () => {
    vi.mocked(runThemePass)
      .mockResolvedValueOnce({
        ...NOTHING_DONE,
        classified: 5,
        skippedChannelIds: ["UCx"],
      })
      .mockRejectedValueOnce(new LlmUnavailableError("connection refused"));
    scheduleThemePass(db, 104);
    await settled(104);
    scheduleThemePass(db, 104);
    await settled(104);
    expect(vi.mocked(runThemePass).mock.calls[1]?.[2]?.skipChannelIds).toEqual(
      new Set(["UCx"]),
    );
    expect(getThemePassStatus(104)).toMatchObject({
      state: "paused",
      lastError: "connection refused",
    });
    expect(scheduleThemePass(db, 104)).toBe(false);
  });
});

describe("scheduleVideoSort", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.mocked(runVideoSort).mockResolvedValue(NOTHING_SORTED);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(runThemePass).mockReset();
    vi.mocked(runVideoSort).mockReset();
    vi.mocked(recordThemeRun).mockClear();
  });

  it("waits after a run with nothing to sort, unless the themes changed", async () => {
    expect(scheduleVideoSort(db, 201)).toBe(true);
    await sortSettled(201);
    expect(scheduleVideoSort(db, 201)).toBe(false);
    expect(scheduleVideoSort(db, 201, { force: true })).toBe(true);
    await sortSettled(201);
    expect(runVideoSort).toHaveBeenCalledTimes(2);
  });

  it("runs again on its own while videos are left", async () => {
    vi.mocked(runVideoSort)
      .mockResolvedValueOnce({ sorted: 600, remaining: 40, skipped: 0 })
      .mockResolvedValueOnce({ sorted: 40, remaining: 0, skipped: 0 });
    scheduleVideoSort(db, 202);
    await vi.waitFor(() => expect(runVideoSort).toHaveBeenCalledTimes(2));
    await sortSettled(202);
    expect(scheduleVideoSort(db, 202)).toBe(false);
    expect(
      vi
        .mocked(recordThemeRun)
        .mock.calls.filter((call) => call[1] === 202)
        .map((call) => [call[2], call[3]]),
    ).toEqual([
      ["videos", "home"],
      ["videos", "continued"],
    ]);
  });

  it("pauses after an outage", async () => {
    vi.mocked(runVideoSort).mockRejectedValueOnce(
      new LlmUnavailableError("connection refused"),
    );
    scheduleVideoSort(db, 203);
    await sortSettled(203);
    expect(scheduleVideoSort(db, 203)).toBe(false);
  });

  it("follows a theme pass that added themes", async () => {
    vi.mocked(runThemePass).mockResolvedValue({
      ...NOTHING_DONE,
      themesAdded: 3,
    });
    scheduleThemePass(db, 204);
    await settled(204);
    await vi.waitFor(() =>
      expect(runVideoSort).toHaveBeenCalledWith(db, 204, expect.anything()),
    );
    expect(
      vi
        .mocked(recordThemeRun)
        .mock.calls.filter((call) => call[1] === 204)
        .map((call) => call[3]),
    ).toEqual(["home", "new-themes"]);
  });

  it("tells which pass runs and which one waits its turn", async () => {
    let finishPass: (() => void) | undefined;
    vi.mocked(runThemePass).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishPass = () => resolve(NOTHING_DONE);
        }),
    );
    scheduleThemePass(db, 205, { trigger: "subscription" });
    scheduleVideoSort(db, 205);
    await vi.waitFor(() => expect(finishPass).toBeDefined());
    expect(getThemeActivity(205)).toMatchObject({
      channels: { state: "running" },
      videos: { state: "waiting" },
    });
    finishPass?.();
    await sortSettled(205);
    expect(getThemeActivity(205)).toMatchObject({
      channels: { state: "idle" },
      videos: { state: "idle" },
    });
    expect(getThemeActivity(205).channels.nextCheckAt).toBeGreaterThan(
      Date.now() / 1000,
    );
  });
});
