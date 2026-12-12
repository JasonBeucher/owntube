import { z } from "zod";
import {
  looksLikeYoutubeChannelId,
  normalizeYoutubeChannelId,
} from "@/lib/youtube-channel-id";
import { clearRecommendationCachesForUser } from "@/server/recommendation/engine";
import { importTakeout } from "@/server/takeout/import";
import { scheduleTitleBackfill } from "@/server/takeout/title-backfill";
import { protectedProcedure, router } from "@/server/trpc/init";

const videoIdSchema = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
/** Unix seconds up to the year 2100. */
const unixSecondsSchema = z.number().int().min(0).max(4_102_444_800);

const watchSchema = z.object({
  videoId: videoIdSchema,
  channelId: z.string().min(1).max(64).nullable(),
  videoTitle: z.string().min(1).max(300).nullable(),
  channelName: z.string().min(1).max(200).nullable(),
  watchedAt: unixSecondsSchema,
  legacyWatchedAt: unixSecondsSchema.optional(),
});

const playlistVideoSchema = z.object({
  videoId: videoIdSchema,
  addedAt: unixSecondsSchema,
});

/** YouTube caps playlists, Watch later included, at 5,000 videos. */
const PLAYLIST_MAX_VIDEOS = 5_000;

const takeoutImportInputSchema = z.object({
  mode: z.enum(["merge", "replace"]),
  history: z.array(watchSchema).max(250_000).optional(),
  subscriptions: z.array(z.string().min(1).max(64)).max(20_000).optional(),
  playlists: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        videos: z.array(playlistVideoSchema).min(1).max(PLAYLIST_MAX_VIDEOS),
      }),
    )
    .max(1_000)
    .optional(),
  watchLater: z.array(playlistVideoSchema).max(PLAYLIST_MAX_VIDEOS).optional(),
});

export const takeoutRouter = router({
  /** Imports the parts of a Google Takeout export read in the browser. */
  import: protectedProcedure
    .input(takeoutImportInputSchema)
    .mutation(({ ctx, input }) => {
      const subscriptions = input.subscriptions
        ?.map(normalizeYoutubeChannelId)
        .filter(looksLikeYoutubeChannelId);
      const result = importTakeout(ctx.db, ctx.userId, {
        ...input,
        subscriptions,
      });
      clearRecommendationCachesForUser(ctx.userId);
      scheduleTitleBackfill(ctx.db, ctx.userId);
      return result;
    }),
});
