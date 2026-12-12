import { logger } from "@/lib/logger";
import type { AppDb } from "@/server/db/client";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import { isLlmEnabled } from "@/server/llm/client";
import { runThemePass, type ThemePassPhase } from "@/server/themes/pipeline";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";

/**
 * Runs theme passes in the background of the web process, like the Takeout
 * title backfill: fire and forget, one pass at a time for the whole server
 * (a local LLM usually serves one request at a time), a pause after an
 * outage, and the progress kept in memory for the Themes page.
 */

export type ThemePassStatus = {
  state: "idle" | "running" | "paused";
  phase: ThemePassPhase | null;
  done: number;
  total: number;
  lastError: string | null;
  /** Unix seconds of the last finished pass in this process. */
  lastFinishedAt: number | null;
};

const OUTAGE_COOLDOWN_MS = 15 * 60_000;
/**
 * After a pass that changed nothing (every channel sorted or left for later),
 * home visits don't start another one for this long; a new subscription does.
 */
const IDLE_COOLDOWN_MS = 60 * 60_000;

const statuses = new Map<number, ThemePassStatus>();
const runningUsers = new Set<number>();
const resumeAfter = new Map<number, number>();
/** Channels the LLM could not classify, retried after a restart or a rebuild. */
const skippedChannels = new Map<number, Set<string>>();
let queue: Promise<void> = Promise.resolve();

const IDLE: ThemePassStatus = {
  state: "idle",
  phase: null,
  done: 0,
  total: 0,
  lastError: null,
  lastFinishedAt: null,
};

export function getThemePassStatus(userId: number): ThemePassStatus {
  const status = statuses.get(userId) ?? IDLE;
  if (
    status.state === "paused" &&
    (resumeAfter.get(userId) ?? 0) <= Date.now()
  ) {
    return { ...status, state: "idle" };
  }
  return status;
}

export function isThemePassRunning(userId: number): boolean {
  return runningUsers.has(userId);
}

function updateStatus(userId: number, patch: Partial<ThemePassStatus>): void {
  statuses.set(userId, { ...getThemePassStatus(userId), ...patch });
}

/**
 * Queues a pass for the user unless one is running, the LLM is off, or a
 * recent pass failed or found nothing to do (`force` skips that pause).
 * Returns whether a pass was queued.
 */
export function scheduleThemePass(
  db: AppDb,
  userId: number,
  options: { rebuild?: boolean; force?: boolean } = {},
): boolean {
  if (!isLlmEnabled() || runningUsers.has(userId)) return false;
  if (!options.force && (resumeAfter.get(userId) ?? 0) > Date.now()) {
    return false;
  }
  if (options.rebuild) skippedChannels.delete(userId);
  resumeAfter.delete(userId);
  runningUsers.add(userId);
  updateStatus(userId, { state: "running", phase: null, done: 0, total: 0 });
  const startedAt = Date.now();
  queue = queue.then(async () => {
    try {
      const skipped = skippedChannels.get(userId) ?? new Set<string>();
      const result = await runThemePass(db, userId, {
        rebuild: options.rebuild,
        skipChannelIds: skipped,
        onProgress: (progress) => {
          updateStatus(userId, progress);
          if (progress.phase !== "taxonomy") clearThemeRowsCache(userId);
        },
      });
      for (const channelId of result.skippedChannelIds) skipped.add(channelId);
      skippedChannels.set(userId, skipped);
      const changed =
        result.classified + result.reclassified + result.themesAdded > 0;
      if (changed) clearThemeRowsCache(userId);
      else resumeAfter.set(userId, Date.now() + IDLE_COOLDOWN_MS);
      updateStatus(userId, {
        state: "idle",
        phase: null,
        lastError: null,
        lastFinishedAt: Math.floor(Date.now() / 1000),
      });
      logger.info("themes.pass_done", {
        userId,
        durationMs: Date.now() - startedAt,
        ...result,
        skippedChannelIds: result.skippedChannelIds.length,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof LlmUnavailableError) {
        resumeAfter.set(userId, Date.now() + OUTAGE_COOLDOWN_MS);
        updateStatus(userId, {
          state: "paused",
          phase: null,
          lastError: message,
        });
        logger.warn("themes.pass_paused", { userId, error: message });
      } else {
        updateStatus(userId, {
          state: "idle",
          phase: null,
          lastError: message,
        });
        logger.error("themes.pass_failed", { userId, error: message });
      }
    } finally {
      runningUsers.delete(userId);
    }
  });
  return true;
}
