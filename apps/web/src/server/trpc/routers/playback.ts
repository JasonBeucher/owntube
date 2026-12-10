import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { RateLimitExceededError } from "@/server/errors/rate-limit-exceeded";
import { UpstreamUnavailableError } from "@/server/errors/upstream-unavailable";
import { loadPlayback } from "@/server/playback/load-plan";
import { upstreamPlaybackSourceSchema } from "@/server/services/proxy.types";
import { getUserSettings } from "@/server/settings/profile";
import { publicProcedure, router } from "@/server/trpc/init";

export const playbackRouter = router({
  /**
   * Everything a player needs to start a video: sources (already proxied for
   * this browser), the preferred one, resume point and SponsorBlock prefs.
   */
  plan: publicProcedure
    .input(
      z.object({
        videoId: z.string().min(11).max(20),
        purpose: z.enum(["watch", "short", "preview"]),
        refresh: z.boolean().optional(),
        preferUpstream: upstreamPlaybackSourceSchema.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const viewer = ctx.userId
        ? { userId: ctx.userId, settings: getUserSettings(ctx.db, ctx.userId) }
        : null;
      try {
        const { result } = await loadPlayback(
          ctx.db,
          input,
          viewer,
          ctx.requestOrigin ?? { appOrigin: "", requestHost: "" },
        );
        return result;
      } catch (error) {
        if (error instanceof RateLimitExceededError) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: error.message,
          });
        }
        if (error instanceof UpstreamUnavailableError) {
          throw new TRPCError({ code: "BAD_GATEWAY", message: error.message });
        }
        throw error;
      }
    }),
});
