import { and, desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { watchHistory } from "@/server/db/schema";
import { latestResumeEntries } from "@/server/playback/resume";
import { clearRecommendationCachesForUser } from "@/server/recommendation/engine";
import { loadWatchedVideoIdsForRecommendations } from "@/server/recommendation/watched-videos";
import { fetchVideoDetail } from "@/server/services/proxy";
import { getUserProxyOverrides } from "@/server/settings/profile";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";
import { protectedProcedure, router } from "@/server/trpc/init";

const MAX_VIDEO_DURATION_SECONDS = 60 * 60 * 24;

const historyEventInputSchema = z.object({
  videoId: z.string().min(5).max(64),
  channelId: z.string().min(1).max(128),
  /** Time actually spent watching. An engagement signal, *not* a seek offset. */
  durationWatched: z
    .number()
    .int()
    .min(0)
    .max(MAX_VIDEO_DURATION_SECONDS)
    .default(0),
  /** Playback offset to resume from. Latest value wins so rewinding moves it back. */
  positionSeconds: z
    .number()
    .int()
    .min(0)
    .max(MAX_VIDEO_DURATION_SECONDS)
    .optional(),
  completed: z.boolean().default(false),
  /** Total video length; 0 = unknown. Rows with 0 are excluded from engagement-weighted signals. */
  videoDurationSeconds: z
    .number()
    .int()
    .min(0)
    .max(MAX_VIDEO_DURATION_SECONDS)
    .default(0),
  /** Recorded from the Shorts feed — kept out of the long-form recommendation signal. */
  isShort: z.boolean().default(false),
  /** Denormalized for history search/display; absent on events from callers without detail loaded. */
  videoTitle: z.string().trim().min(1).max(300).optional(),
  channelName: z.string().trim().min(1).max(200).optional(),
});

const markWatchedInputSchema = z.object({
  videoId: z.string().min(5).max(64),
  channelId: z.string().min(1).max(128).optional(),
  videoDurationSeconds: z
    .number()
    .int()
    .min(0)
    .max(MAX_VIDEO_DURATION_SECONDS)
    .default(0),
  videoTitle: z.string().trim().min(1).max(300).optional(),
  channelName: z.string().trim().min(1).max(200).optional(),
});

const historyPageInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(128).optional(),
});

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

export const historyRouter = router({
  watchedVideoIds: protectedProcedure.query(({ ctx }) => {
    return [...loadWatchedVideoIdsForRecommendations(ctx.db, ctx.userId)];
  }),
  upsertEvent: protectedProcedure
    .input(historyEventInputSchema)
    .mutation(async ({ ctx, input }) => {
      const ts = nowUnix();
      const recent = ctx.db
        .select()
        .from(watchHistory)
        .where(
          and(
            eq(watchHistory.userId, ctx.userId),
            eq(watchHistory.videoId, input.videoId),
            eq(watchHistory.isDeleted, 0),
          ),
        )
        .orderBy(desc(watchHistory.startedAt))
        .limit(1)
        .all()[0];

      if (recent && ts - recent.startedAt < 30 * 60) {
        const duration = Math.max(
          recent.durationWatched,
          input.durationWatched,
        );
        const completed = recent.completed || (input.completed ? 1 : 0);
        ctx.db
          .update(watchHistory)
          .set({
            durationWatched: duration,
            // Unlike durationWatched this is not monotonic: seeking backwards
            // must move the resume point back, so the newest value wins.
            positionSeconds:
              input.positionSeconds ?? recent.positionSeconds ?? 0,
            completed,
            videoDurationSeconds: Math.max(
              recent.videoDurationSeconds,
              input.videoDurationSeconds,
            ),
            videoTitle: recent.videoTitle ?? input.videoTitle ?? null,
            channelName: recent.channelName ?? input.channelName ?? null,
            createdAt: ts,
          })
          .where(eq(watchHistory.id, recent.id))
          .run();
        if (input.completed) {
          clearRecommendationCachesForUser(ctx.userId);
          clearThemeRowsCache(ctx.userId);
        }
        return { id: recent.id, updated: true };
      }

      const inserted = ctx.db
        .insert(watchHistory)
        .values({
          userId: ctx.userId,
          videoId: input.videoId,
          channelId: input.channelId,
          startedAt: ts,
          durationWatched: input.durationWatched,
          // Callers that don't track the offset (the web WatchTracker) carry the
          // last known one forward: resumePositions reads the newest row, and a
          // 0 here would wipe the resume point another device recorded.
          positionSeconds:
            input.positionSeconds ?? recent?.positionSeconds ?? 0,
          completed: input.completed ? 1 : 0,
          videoDurationSeconds: input.videoDurationSeconds,
          isDeleted: 0,
          isShort: input.isShort ? 1 : 0,
          videoTitle: input.videoTitle ?? null,
          channelName: input.channelName ?? null,
          createdAt: ts,
        })
        .returning({ id: watchHistory.id })
        .get();
      if (input.completed) {
        clearRecommendationCachesForUser(ctx.userId);
        clearThemeRowsCache(ctx.userId);
      }
      return { id: inserted.id, updated: false };
    }),
  /**
   * Marks a video as completely watched from a card or list menu. Updates the
   * latest history row when one exists so partially watched entries finish in
   * place without duplicating history; otherwise inserts a completed row.
   */
  markWatched: protectedProcedure
    .input(markWatchedInputSchema)
    .mutation(({ ctx, input }) => {
      const ts = nowUnix();
      const recent = ctx.db
        .select()
        .from(watchHistory)
        .where(
          and(
            eq(watchHistory.userId, ctx.userId),
            eq(watchHistory.videoId, input.videoId),
            eq(watchHistory.isDeleted, 0),
          ),
        )
        .orderBy(desc(watchHistory.startedAt))
        .limit(1)
        .all()[0];

      if (recent) {
        const videoDurationSeconds = Math.max(
          recent.videoDurationSeconds,
          input.videoDurationSeconds,
        );
        const durationWatched = Math.max(
          recent.durationWatched,
          videoDurationSeconds,
        );
        const positionSeconds =
          videoDurationSeconds > 0
            ? videoDurationSeconds
            : recent.positionSeconds;
        const channelId =
          recent.channelId && recent.channelId !== "unknown"
            ? recent.channelId
            : (input.channelId ?? recent.channelId);
        ctx.db
          .update(watchHistory)
          .set({
            channelId,
            durationWatched,
            positionSeconds,
            completed: 1,
            videoDurationSeconds,
            videoTitle: recent.videoTitle ?? input.videoTitle ?? null,
            channelName: recent.channelName ?? input.channelName ?? null,
            createdAt: ts,
          })
          .where(eq(watchHistory.id, recent.id))
          .run();
        clearRecommendationCachesForUser(ctx.userId);
        clearThemeRowsCache(ctx.userId);
        return { id: recent.id, updated: true };
      }

      const duration = input.videoDurationSeconds;
      const inserted = ctx.db
        .insert(watchHistory)
        .values({
          userId: ctx.userId,
          videoId: input.videoId,
          channelId: input.channelId ?? "unknown",
          startedAt: ts,
          durationWatched: duration,
          positionSeconds: duration,
          completed: 1,
          videoDurationSeconds: duration,
          isDeleted: 0,
          isShort: 0,
          videoTitle: input.videoTitle ?? null,
          channelName: input.channelName ?? null,
          createdAt: ts,
        })
        .returning({ id: watchHistory.id })
        .get();
      clearRecommendationCachesForUser(ctx.userId);
      clearThemeRowsCache(ctx.userId);
      return { id: inserted.id, updated: false };
    }),
  list: protectedProcedure
    .input(historyPageInputSchema)
    .query(async ({ ctx, input }) => {
      const offset = (input.page - 1) * input.pageSize;
      const q = input.q?.trim();
      const baseWhere = and(
        eq(watchHistory.userId, ctx.userId),
        eq(watchHistory.isDeleted, 0),
      );
      const where = q
        ? and(
            baseWhere,
            or(
              like(watchHistory.videoTitle, `%${q}%`),
              like(watchHistory.channelName, `%${q}%`),
              like(watchHistory.videoId, `%${q}%`),
              like(watchHistory.channelId, `%${q}%`),
            ),
          )
        : baseWhere;
      const rows = ctx.db
        .select({
          id: watchHistory.id,
          videoId: watchHistory.videoId,
          channelId: watchHistory.channelId,
          startedAt: watchHistory.startedAt,
          durationWatched: watchHistory.durationWatched,
          positionSeconds: watchHistory.positionSeconds,
          videoDurationSeconds: watchHistory.videoDurationSeconds,
          completed: watchHistory.completed,
          videoTitle: watchHistory.videoTitle,
          channelName: watchHistory.channelName,
        })
        .from(watchHistory)
        .where(where)
        .orderBy(desc(watchHistory.startedAt))
        .limit(input.pageSize)
        .offset(offset)
        .all();
      const overrides = getUserProxyOverrides(ctx.db, ctx.userId);
      const enriched = await Promise.all(
        rows.map(async (row) => {
          // Rows written since titles were denormalized need no upstream call;
          // the client derives the thumbnail from videoId.
          if (row.videoTitle) {
            return {
              ...row,
              videoTitle: row.videoTitle,
              thumbnailUrl: undefined as string | undefined,
              channelName: row.channelName ?? row.channelId,
            };
          }
          try {
            const detail = await fetchVideoDetail(
              ctx.db,
              { videoId: row.videoId },
              overrides,
            );
            return {
              ...row,
              videoTitle: detail.title,
              thumbnailUrl: detail.thumbnailUrl,
              channelName: detail.channelName ?? row.channelId,
            };
          } catch {
            return {
              ...row,
              videoTitle: row.videoId,
              thumbnailUrl: undefined,
              channelName: row.channelId,
            };
          }
        }),
      );
      return enriched;
    }),
  /**
   * Resume offsets for a batch of videos, so a feed can render progress bars
   * and a "continue watching" shelf without one request per card.
   */
  resumePositions: protectedProcedure
    .input(z.object({ videoIds: z.array(z.string().min(1).max(64)).max(200) }))
    .query(({ ctx, input }) => {
      const latest = latestResumeEntries(ctx.db, ctx.userId, input.videoIds);
      return [...latest].map(([videoId, entry]) => ({ videoId, ...entry }));
    }),
  softDelete: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(({ ctx, input }) => {
      ctx.db
        .update(watchHistory)
        .set({ isDeleted: 1 })
        .where(
          and(
            eq(watchHistory.id, input.id),
            eq(watchHistory.userId, ctx.userId),
          ),
        )
        .run();
      return { ok: true };
    }),
});
