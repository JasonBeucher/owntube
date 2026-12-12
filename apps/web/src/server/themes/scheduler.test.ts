import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppDb } from "@/server/db/client";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import { runThemePass } from "@/server/themes/pipeline";
import {
  getThemePassStatus,
  isThemePassRunning,
  scheduleThemePass,
} from "@/server/themes/scheduler";

vi.mock("@/server/themes/pipeline", () => ({ runThemePass: vi.fn() }));

const db = {} as AppDb;
const NOTHING_DONE = {
  classified: 0,
  reclassified: 0,
  themesAdded: 0,
  skippedChannelIds: [],
};

async function settled(userId: number) {
  await vi.waitFor(() => expect(isThemePassRunning(userId)).toBe(false));
}

describe("scheduleThemePass", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(runThemePass).mockReset();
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
