import { and, desc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { AppDb } from "@/server/db/client";
import { themeRuns } from "@/server/db/schema";
import { LlmUnavailableError } from "@/server/errors/llm-unavailable";
import {
  emptyLlmUsage,
  type LlmUsage,
  trackLlmUsage,
} from "@/server/llm/client";
import { nowUnix } from "@/server/themes/store";

/**
 * The last passes of the local LLM, for the Activity page. A pass is written
 * when it starts and after each batch, so a running one shows what it has
 * done so far; a pass that found nothing to do is not kept.
 */

/** Passes kept per user: the Activity page lists them all. */
export const THEME_RUNS_KEPT = 5;

export type ThemeRunKind = "channels" | "videos" | "discovery";

export type ThemeRunTrigger =
  /** A Home visit found work to do. */
  | "home"
  | "subscription"
  | "rebuild"
  /** A theme was created, renamed, described, merged or deleted. */
  | "themes-edited"
  /** A channel pass added themes, so videos may go into them. */
  | "new-themes"
  /** The previous pass stopped at its size limit with work left. */
  | "continued"
  /** The Discover searches were a day old. */
  | "daily";

export type ThemeRunStatus = "running" | "done" | "failed" | "paused";

const summarySchema = z.object({
  sorted: z.number().optional(),
  skipped: z.number().optional(),
  remaining: z.number().optional(),
  classified: z.number().optional(),
  reclassified: z.number().optional(),
  themesAdded: z.number().optional(),
  searches: z.number().optional(),
});

export type ThemeRunSummary = z.infer<typeof summarySchema>;

const detailSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("video"),
    channel: z.string(),
    title: z.string(),
    /** Theme before this pass: absent for a first sort, null for Other. */
    from: z.string().nullable().optional(),
    /** Null: no theme fits (Other); absent: the LLM gave no answer. */
    to: z.string().nullable().optional(),
  }),
  z.object({
    type: z.literal("channel"),
    channel: z.string(),
    theme: z.string().nullable(),
    secondary: z.string().nullable(),
    confidence: z.number().nullable(),
    phase: z.enum(["classify", "reclassify"]),
  }),
  z.object({
    type: z.literal("theme"),
    name: z.string(),
    description: z.string(),
  }),
  z.object({
    type: z.literal("search"),
    query: z.string(),
    theme: z.string().nullable(),
  }),
]);

export type ThemeRunDetail = z.infer<typeof detailSchema>;
export type VideoRunDetail = Extract<ThemeRunDetail, { type: "video" }>;

const detailsSchema = z.array(z.unknown()).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = detailSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

function parseJson<T>(json: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const parsed = schema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

/** Passes running in this process; a "running" row left by a restart is not. */
const activeRuns = new Set<number>();

export function startThemeRun(
  db: AppDb,
  userId: number,
  kind: ThemeRunKind,
  trigger: ThemeRunTrigger,
): number {
  const row = db
    .insert(themeRuns)
    .values({ userId, kind, trigger, status: "running", startedAt: nowUnix() })
    .returning({ id: themeRuns.id })
    .get();
  activeRuns.add(row.id);
  return row.id;
}

export type ThemeRunUpdate = {
  summary?: ThemeRunSummary;
  details?: readonly ThemeRunDetail[];
  usage?: LlmUsage;
};

function runValues(update: ThemeRunUpdate) {
  return {
    ...(update.summary ? { summaryJson: JSON.stringify(update.summary) } : {}),
    ...(update.details ? { detailsJson: JSON.stringify(update.details) } : {}),
    ...(update.usage
      ? {
          llmCalls: update.usage.calls,
          llmMs: update.usage.durationMs,
          promptTokens: update.usage.promptTokens,
          completionTokens: update.usage.completionTokens,
        }
      : {}),
  };
}

/** Saves what a running pass has done so far. */
export function updateThemeRun(
  db: AppDb,
  runId: number,
  update: ThemeRunUpdate,
): void {
  const values = runValues(update);
  if (Object.keys(values).length === 0) return;
  db.update(themeRuns).set(values).where(eq(themeRuns.id, runId)).run();
}

/**
 * Ends a pass. One that finished with nothing done and no LLM call is
 * dropped, so idle checks don't push real passes out of the list.
 */
export function finishThemeRun(
  db: AppDb,
  userId: number,
  runId: number,
  update: ThemeRunUpdate & {
    status: Exclude<ThemeRunStatus, "running">;
    error?: string | null;
  },
): void {
  activeRuns.delete(runId);
  const empty =
    update.status === "done" &&
    (update.details?.length ?? 0) === 0 &&
    (update.usage?.calls ?? 0) === 0;
  if (empty) {
    db.delete(themeRuns).where(eq(themeRuns.id, runId)).run();
    return;
  }
  db.update(themeRuns)
    .set({
      ...runValues(update),
      status: update.status,
      finishedAt: nowUnix(),
      error: update.error ?? null,
    })
    .where(eq(themeRuns.id, runId))
    .run();
  pruneThemeRuns(db, userId);
}

function pruneThemeRuns(db: AppDb, userId: number): void {
  const kept = db
    .select({ id: themeRuns.id })
    .from(themeRuns)
    .where(eq(themeRuns.userId, userId))
    .orderBy(desc(themeRuns.startedAt), desc(themeRuns.id))
    .limit(THEME_RUNS_KEPT)
    .all()
    .map((row) => row.id);
  db.delete(themeRuns)
    .where(and(eq(themeRuns.userId, userId), notInArray(themeRuns.id, kept)))
    .run();
}

export type ThemeRunView = {
  id: number;
  kind: ThemeRunKind;
  trigger: ThemeRunTrigger;
  /** "interrupted": the server restarted while it ran. */
  status: ThemeRunStatus | "interrupted";
  startedAt: number;
  finishedAt: number | null;
  summary: ThemeRunSummary;
  llm: LlmUsage;
  error: string | null;
};

/** The kept passes, newest first, without their item lists. */
export function listThemeRuns(db: AppDb, userId: number): ThemeRunView[] {
  return db
    .select({
      id: themeRuns.id,
      kind: themeRuns.kind,
      trigger: themeRuns.trigger,
      status: themeRuns.status,
      startedAt: themeRuns.startedAt,
      finishedAt: themeRuns.finishedAt,
      summaryJson: themeRuns.summaryJson,
      llmCalls: themeRuns.llmCalls,
      llmMs: themeRuns.llmMs,
      promptTokens: themeRuns.promptTokens,
      completionTokens: themeRuns.completionTokens,
      error: themeRuns.error,
    })
    .from(themeRuns)
    .where(eq(themeRuns.userId, userId))
    .orderBy(desc(themeRuns.startedAt), desc(themeRuns.id))
    .limit(THEME_RUNS_KEPT)
    .all()
    .map((row) => ({
      id: row.id,
      kind: row.kind,
      trigger: row.trigger as ThemeRunTrigger,
      status:
        row.status === "running" && !activeRuns.has(row.id)
          ? "interrupted"
          : row.status,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
      summary: parseJson(row.summaryJson, summarySchema, {}),
      llm: {
        calls: row.llmCalls,
        durationMs: row.llmMs,
        promptTokens: row.promptTokens,
        completionTokens: row.completionTokens,
      },
      error: row.error,
    }));
}

/** What one pass did, item by item; null when it is no longer kept. */
export function readThemeRunDetails(
  db: AppDb,
  userId: number,
  runId: number,
): ThemeRunDetail[] | null {
  const row = db
    .select({ detailsJson: themeRuns.detailsJson })
    .from(themeRuns)
    .where(and(eq(themeRuns.userId, userId), eq(themeRuns.id, runId)))
    .get();
  return row ? parseJson(row.detailsJson, detailsSchema, []) : null;
}

export type ThemeRunRecorder = {
  /** Adds what a batch did; the running pass shows it at once. */
  addDetails: (details: readonly ThemeRunDetail[]) => void;
  setSummary: (summary: ThemeRunSummary) => void;
};

/**
 * Runs one pass of the local LLM and keeps its record: started now, saved
 * after each batch, finished with its counts, or as paused (the LLM did not
 * answer) or failed. The work's error is rethrown for the scheduler.
 */
export async function recordThemeRun<T>(
  db: AppDb,
  userId: number,
  kind: ThemeRunKind,
  trigger: ThemeRunTrigger,
  work: (
    recorder: ThemeRunRecorder,
  ) => Promise<{ value: T; summary: ThemeRunSummary }>,
): Promise<T> {
  const runId = startThemeRun(db, userId, kind, trigger);
  const usage = emptyLlmUsage();
  const details: ThemeRunDetail[] = [];
  let summary: ThemeRunSummary = {};
  const recorder: ThemeRunRecorder = {
    addDetails(more) {
      if (more.length === 0) return;
      details.push(...more);
      updateThemeRun(db, runId, { details, summary, usage });
    },
    setSummary(next) {
      summary = next;
      updateThemeRun(db, runId, { summary, usage });
    },
  };
  try {
    const result = await trackLlmUsage(usage, () => work(recorder));
    finishThemeRun(db, userId, runId, {
      status: "done",
      summary: result.summary,
      details,
      usage,
    });
    return result.value;
  } catch (error) {
    finishThemeRun(db, userId, runId, {
      status: error instanceof LlmUnavailableError ? "paused" : "failed",
      summary,
      details,
      usage,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
