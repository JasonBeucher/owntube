import { logger } from "@/lib/logger";
import type { AppDb } from "@/server/db/client";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import { isLlmEnabled } from "@/server/llm/client";
import {
  recordThemeRun,
  type ThemeRunKind,
  type ThemeRunTrigger,
} from "@/server/themes/activity";
import { runThemePass, type ThemePassPhase } from "@/server/themes/pipeline";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";
import {
  runVideoSort,
  type VideoSortProgress,
} from "@/server/themes/video-sort";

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
/** The pass the queue is running for each user, if any. */
const executing = new Map<number, Exclude<ThemeRunKind, "discovery">>();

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
  options: {
    rebuild?: boolean;
    force?: boolean;
    trigger?: ThemeRunTrigger;
  } = {},
): boolean {
  if (!isLlmEnabled() || runningUsers.has(userId)) return false;
  if (!options.force && (resumeAfter.get(userId) ?? 0) > Date.now()) {
    return false;
  }
  if (options.rebuild) skippedChannels.delete(userId);
  resumeAfter.delete(userId);
  runningUsers.add(userId);
  updateStatus(userId, { state: "running", phase: null, done: 0, total: 0 });
  let themesChanged = false;
  queue = queue.then(async () => {
    const startedAt = Date.now();
    executing.set(userId, "channels");
    try {
      const skipped = skippedChannels.get(userId) ?? new Set<string>();
      const result = await recordThemeRun(
        db,
        userId,
        "channels",
        options.trigger ?? "home",
        async (recorder) => {
          const passResult = await runThemePass(db, userId, {
            rebuild: options.rebuild,
            skipChannelIds: skipped,
            onProgress: (progress) => {
              updateStatus(userId, progress);
              if (progress.phase !== "taxonomy") clearThemeRowsCache(userId);
            },
            onDetails: recorder.addDetails,
          });
          return {
            value: passResult,
            summary: {
              classified: passResult.classified,
              reclassified: passResult.reclassified,
              themesAdded: passResult.themesAdded,
              skipped: passResult.skippedChannelIds.length,
            },
          };
        },
      );
      for (const channelId of result.skippedChannelIds) skipped.add(channelId);
      skippedChannels.set(userId, skipped);
      const changed =
        result.classified + result.reclassified + result.themesAdded > 0;
      if (changed) clearThemeRowsCache(userId);
      else resumeAfter.set(userId, Date.now() + IDLE_COOLDOWN_MS);
      themesChanged = result.themesAdded > 0;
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
      executing.delete(userId);
      runningUsers.delete(userId);
    }
    // New themes change what the videos may be sorted into.
    if (themesChanged) {
      scheduleVideoSort(db, userId, { force: true, trigger: "new-themes" });
    }
  });
  return true;
}

/** After a run that left nothing to sort, home visits wait this long. */
const VIDEO_SORT_IDLE_MS = 10 * 60_000;

const videoSortRunning = new Set<number>();
const videoSortResumeAfter = new Map<number, number>();
/** Users whose last video sorting stopped because the LLM did not answer. */
const videoSortOutage = new Set<number>();
const videoSortProgress = new Map<number, VideoSortProgress>();

export function getVideoSortStatus(userId: number): {
  running: boolean;
  done: number;
  total: number;
} {
  const progress = videoSortProgress.get(userId);
  return {
    running: videoSortRunning.has(userId),
    done: progress?.done ?? 0,
    total: progress?.total ?? 0,
  };
}

/**
 * Queues a run of the video sorting, behind any theme pass (one LLM request
 * at a time). Skipped while one runs, and for a while after a run found
 * nothing to sort or the LLM was down, unless `force` (themes edited).
 */
export function scheduleVideoSort(
  db: AppDb,
  userId: number,
  options: { force?: boolean; trigger?: ThemeRunTrigger } = {},
): boolean {
  if (!isLlmEnabled() || videoSortRunning.has(userId)) return false;
  if (!options.force && (videoSortResumeAfter.get(userId) ?? 0) > Date.now()) {
    return false;
  }
  videoSortResumeAfter.delete(userId);
  videoSortOutage.delete(userId);
  videoSortRunning.add(userId);
  let more = false;
  queue = queue.then(async () => {
    const startedAt = Date.now();
    executing.set(userId, "videos");
    try {
      const result = await recordThemeRun(
        db,
        userId,
        "videos",
        options.trigger ?? "home",
        async (recorder) => {
          const sortResult = await runVideoSort(db, userId, {
            onProgress: (progress) => {
              videoSortProgress.set(userId, progress);
              recorder.setSummary({
                sorted: progress.done,
                remaining: progress.total - progress.done,
              });
            },
            onDetails: recorder.addDetails,
          });
          return { value: sortResult, summary: sortResult };
        },
      );
      if (result.sorted > 0) clearThemeRowsCache(userId);
      more = result.sorted > 0 && result.remaining > 0;
      if (!more) {
        videoSortResumeAfter.set(userId, Date.now() + VIDEO_SORT_IDLE_MS);
      }
      logger.info("themes.videos_sorted", {
        userId,
        durationMs: Date.now() - startedAt,
        ...result,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const outage = error instanceof LlmUnavailableError;
      videoSortResumeAfter.set(
        userId,
        Date.now() + (outage ? OUTAGE_COOLDOWN_MS : VIDEO_SORT_IDLE_MS),
      );
      if (outage) {
        videoSortOutage.add(userId);
        logger.warn("themes.videos_paused", { userId, error: message });
      } else {
        logger.error("themes.videos_failed", { userId, error: message });
      }
    } finally {
      executing.delete(userId);
      videoSortRunning.delete(userId);
      videoSortProgress.delete(userId);
    }
    if (more) {
      scheduleVideoSort(db, userId, { force: true, trigger: "continued" });
    }
  });
  return true;
}

export type ThemeWorkState = {
  /** `waiting`: queued behind another pass. */
  state: "running" | "waiting" | "paused" | "idle";
  /**
   * Unix seconds from which a Home visit may start the next pass, when that
   * is later than now (a pause after an outage, or a rest after an idle run).
   */
  nextCheckAt: number | null;
};

function nextCheckAt(resumeAt: number | undefined): number | null {
  return resumeAt && resumeAt > Date.now() ? Math.ceil(resumeAt / 1000) : null;
}

/** Live state of the channel and video sorting, for the Activity page. */
export function getThemeActivity(userId: number): {
  channels: ThemeWorkState & {
    phase: ThemePassPhase | null;
    done: number;
    total: number;
    lastError: string | null;
  };
  videos: ThemeWorkState & { done: number; total: number };
} {
  const passStatus = getThemePassStatus(userId);
  const videoStatus = getVideoSortStatus(userId);
  const now = executing.get(userId);
  const channelsNext = nextCheckAt(resumeAfter.get(userId));
  const videosNext = nextCheckAt(videoSortResumeAfter.get(userId));
  return {
    channels: {
      state:
        now === "channels"
          ? "running"
          : runningUsers.has(userId)
            ? "waiting"
            : passStatus.state === "paused"
              ? "paused"
              : "idle",
      nextCheckAt: channelsNext,
      phase: now === "channels" ? passStatus.phase : null,
      done: passStatus.done,
      total: passStatus.total,
      lastError: passStatus.lastError,
    },
    videos: {
      state:
        now === "videos"
          ? "running"
          : videoSortRunning.has(userId)
            ? "waiting"
            : videoSortOutage.has(userId) && videosNext !== null
              ? "paused"
              : "idle",
      nextCheckAt: videosNext,
      done: videoStatus.done,
      total: videoStatus.total,
    },
  };
}
