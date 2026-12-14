import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { slugifyThemeName, uniqueThemeSlug } from "@/lib/home-theme-slug";
import { normalizeYoutubeChannelId } from "@/lib/youtube-channel-id";
import type { AppDb } from "@/server/db/client";
import { isLlmEnabled } from "@/server/llm/client";
import { listThemeRuns, readThemeRunDetails } from "@/server/themes/activity";
import {
  buildDiscoveryRow,
  clearDiscoverySearches,
  isGeneratingSearches,
} from "@/server/themes/discovery";
import { rankThemes, themeWeights } from "@/server/themes/ranking";
import {
  cleanThemeName,
  foldThemeName,
  THEME_DESCRIPTION_MAX_LENGTH,
  THEME_NAME_MAX_LENGTH,
} from "@/server/themes/responses";
import { clearThemeRowsCache } from "@/server/themes/rows-cache";
import {
  getThemeActivity,
  getThemePassStatus,
  getVideoSortStatus,
  isThemePassRunning,
  scheduleThemePass,
  scheduleVideoSort,
} from "@/server/themes/scheduler";
import {
  channelWatchWeights,
  clearAiThemes,
  countUnclassifiedChannels,
  deleteTheme,
  insertThemes,
  listSubscribedChannels,
  listUserThemes,
  mergeThemes,
  nowUnix,
  readChannelThemes,
  readUserTheme,
  saveThemeOrder,
  saveUserClassification,
  type ThemeRow,
  touchThemes,
} from "@/server/themes/store";
import {
  buildHomeThemeRows,
  buildThemeFeed,
  subscribedAssignments,
} from "@/server/themes/theme-videos";
import {
  countPendingThemeVideos,
  countSortedThemeVideos,
  resortChannelVideos,
  themesVersion,
} from "@/server/themes/video-themes";
import { protectedProcedure, router } from "@/server/trpc/init";

const themeIdSchema = z.number().int().positive();
const channelIdSchema = z.string().min(1).max(128);
const themeNameSchema = z.string().min(1).max(100);

function requireTheme(db: AppDb, userId: number, themeId: number): ThemeRow {
  const theme = readUserTheme(db, userId, themeId);
  if (!theme) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Theme not found" });
  }
  return theme;
}

/** Trimmed name, unique among the user's themes (accents and case ignored). */
function validThemeName(
  db: AppDb,
  userId: number,
  rawName: string,
  exceptThemeId?: number,
): string {
  const name = cleanThemeName(rawName);
  if (!name || name.length > THEME_NAME_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A theme name has 1 to ${THEME_NAME_MAX_LENGTH} characters`,
    });
  }
  const folded = foldThemeName(name);
  const taken = listUserThemes(db, userId).some(
    (theme) =>
      theme.id !== exceptThemeId && foldThemeName(theme.name) === folded,
  );
  if (taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A theme with this name already exists",
    });
  }
  return name;
}

/** Themes in home order, with their watch weight. */
function rankedThemes(db: AppDb, userId: number) {
  const assignments = subscribedAssignments(db, userId);
  const weights = channelWatchWeights(db, userId, nowUnix());
  return {
    assignments,
    ranked: rankThemes(
      listUserThemes(db, userId),
      themeWeights(assignments, weights),
    ),
  };
}

function afterChange(userId: number): { ok: true } {
  clearThemeRowsCache(userId);
  return { ok: true };
}

/** The themes the LLM sorts videos into changed: recent videos are sorted again. */
function afterThemesEdited(db: AppDb, userId: number): { ok: true } {
  scheduleVideoSort(db, userId, { force: true, trigger: "themes-edited" });
  return afterChange(userId);
}

export const themesRouter = router({
  status: protectedProcedure.query(({ ctx }) => {
    const enabled = isLlmEnabled();
    const subscriptionCount = listSubscribedChannels(ctx.db, ctx.userId).length;
    const unclassified = countUnclassifiedChannels(ctx.db, ctx.userId);
    return {
      enabled,
      ...getThemePassStatus(ctx.userId),
      videoSort: getVideoSortStatus(ctx.userId),
      subscriptionCount,
      classifiedCount: subscriptionCount - unclassified,
      themeCount: listUserThemes(ctx.db, ctx.userId).length,
    };
  }),

  list: protectedProcedure.query(({ ctx }) => {
    const { assignments, ranked } = rankedThemes(ctx.db, ctx.userId);
    const subscribed = listSubscribedChannels(ctx.db, ctx.userId);
    const classified = new Set(assignments.map((row) => row.channelId));
    return {
      themes: ranked.map((theme) => ({
        id: theme.id,
        name: theme.name,
        description: theme.description,
        source: theme.source,
        hiddenOnHome: theme.hiddenOnHome,
        position: theme.position,
        weight: Math.round(theme.weight * 10) / 10,
        channelCount: assignments.filter((row) => row.themeId === theme.id)
          .length,
        secondaryCount: assignments.filter(
          (row) => row.secondaryThemeId === theme.id,
        ).length,
      })),
      otherCount: assignments.filter((row) => row.themeId === null).length,
      unclassifiedCount: subscribed.filter(
        (channel) => !classified.has(channel.channelId),
      ).length,
    };
  }),

  /** Channels of a theme, or of the Other group (with unclassified ones). */
  channels: protectedProcedure
    .input(z.object({ themeId: themeIdSchema.nullable() }))
    .query(({ ctx, input }) => {
      const rows = new Map(
        readChannelThemes(ctx.db, ctx.userId).map((row) => [
          row.channelId,
          row,
        ]),
      );
      return listSubscribedChannels(ctx.db, ctx.userId)
        .flatMap((channel) => {
          const row = rows.get(channel.channelId);
          const themeId = row?.themeId ?? null;
          const secondaryThemeId = row?.secondaryThemeId ?? null;
          const role: "primary" | "secondary" | null =
            input.themeId === null
              ? themeId === null
                ? "primary"
                : null
              : themeId === input.themeId
                ? "primary"
                : secondaryThemeId === input.themeId
                  ? "secondary"
                  : null;
          if (role === null) return [];
          return [
            {
              channelId: channel.channelId,
              name: channel.name ?? channel.channelId,
              avatarUrl: channel.avatarUrl,
              views: channel.views,
              themeId,
              secondaryThemeId,
              confidence: row?.confidence ?? null,
              source: row?.source ?? null,
              role,
            },
          ];
        })
        .sort((a, b) =>
          a.role !== b.role
            ? a.role === "primary"
              ? -1
              : 1
            : b.views - a.views || a.name.localeCompare(b.name, "fr"),
        );
    }),

  /** Theme of one channel, for the channel page. */
  channelTheme: protectedProcedure
    .input(z.object({ channelId: channelIdSchema }))
    .query(({ ctx, input }) => {
      const channelId = normalizeYoutubeChannelId(input.channelId);
      const row = readChannelThemes(ctx.db, ctx.userId).find(
        (item) => item.channelId === channelId,
      );
      return {
        enabled: isLlmEnabled(),
        themes: listUserThemes(ctx.db, ctx.userId)
          .map((theme) => ({ id: theme.id, name: theme.name }))
          .sort((a, b) => a.name.localeCompare(b.name, "fr")),
        themeId: row?.themeId ?? null,
        secondaryThemeId: row?.secondaryThemeId ?? null,
        source: row?.source ?? null,
      };
    }),

  /**
   * Home rows. Starts a pass in the background when subscriptions are not
   * classified yet; until then the home page keeps its channel feed.
   */
  rows: protectedProcedure
    .input(
      z.object({
        limitThemes: z.number().int().min(1).max(12).default(6),
        perRow: z.number().int().min(4).max(30).default(16),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (!isLlmEnabled()) {
        return { enabled: false, running: false, rows: [] };
      }
      if (countUnclassifiedChannels(ctx.db, ctx.userId) > 0) {
        scheduleThemePass(ctx.db, ctx.userId);
      }
      const rows = await buildHomeThemeRows(ctx.db, ctx.userId, input);
      scheduleVideoSort(ctx.db, ctx.userId);
      return {
        enabled: true,
        running: isThemePassRunning(ctx.userId),
        rows,
      };
    }),

  /** The Discover row: videos from unknown channels, on searches the LLM picked. */
  discovery: protectedProcedure
    .input(z.object({ limit: z.number().int().min(4).max(30).default(16) }))
    .query(async ({ ctx, input }) => ({
      enabled: isLlmEnabled(),
      videos: await buildDiscoveryRow(ctx.db, ctx.userId, input.limit),
    })),

  /** What the local LLM is doing now, and its last passes. */
  activity: protectedProcedure.query(({ ctx }) => {
    const live = getThemeActivity(ctx.userId);
    const subscriptionCount = listSubscribedChannels(ctx.db, ctx.userId).length;
    return {
      enabled: isLlmEnabled(),
      channels: {
        ...live.channels,
        classifiedCount:
          subscriptionCount - countUnclassifiedChannels(ctx.db, ctx.userId),
        subscriptionCount,
      },
      videos: {
        ...live.videos,
        sortedCount: countSortedThemeVideos(ctx.db, ctx.userId),
        waitingCount: countPendingThemeVideos(
          ctx.db,
          ctx.userId,
          themesVersion(listUserThemes(ctx.db, ctx.userId)),
        ),
      },
      discovery: { running: isGeneratingSearches(ctx.userId) },
      runs: listThemeRuns(ctx.db, ctx.userId),
    };
  }),

  /** What one of the last passes did, item by item. */
  activityRun: protectedProcedure
    .input(z.object({ runId: z.number().int().positive() }))
    .query(({ ctx, input }) => {
      const details = readThemeRunDetails(ctx.db, ctx.userId, input.runId);
      if (!details) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This pass is no longer kept",
        });
      }
      return { details };
    }),

  themeFeed: protectedProcedure
    .input(z.object({ themeId: themeIdSchema }))
    .query(async ({ ctx, input }) => {
      const theme = requireTheme(ctx.db, ctx.userId, input.themeId);
      return {
        theme: {
          id: theme.id,
          name: theme.name,
          description: theme.description,
          hiddenOnHome: theme.hiddenOnHome,
        },
        videos: await buildThemeFeed(ctx.db, ctx.userId, theme),
      };
    }),

  setChannelTheme: protectedProcedure
    .input(
      z.object({
        channelId: channelIdSchema,
        themeId: themeIdSchema.nullable(),
        secondaryThemeId: themeIdSchema.nullable().default(null),
      }),
    )
    .mutation(({ ctx, input }) => {
      if (input.themeId !== null)
        requireTheme(ctx.db, ctx.userId, input.themeId);
      if (input.secondaryThemeId !== null) {
        requireTheme(ctx.db, ctx.userId, input.secondaryThemeId);
      }
      const channelId = normalizeYoutubeChannelId(input.channelId);
      saveUserClassification(
        ctx.db,
        ctx.userId,
        channelId,
        input.themeId,
        input.secondaryThemeId !== input.themeId
          ? input.secondaryThemeId
          : null,
      );
      if (resortChannelVideos(ctx.db, ctx.userId, channelId) > 0) {
        return afterThemesEdited(ctx.db, ctx.userId);
      }
      return afterChange(ctx.userId);
    }),

  create: protectedProcedure
    .input(z.object({ name: themeNameSchema }))
    .mutation(({ ctx, input }) => {
      const name = validThemeName(ctx.db, ctx.userId, input.name);
      const slug = uniqueThemeSlug(
        slugifyThemeName(name),
        new Set([
          "other",
          ...listUserThemes(ctx.db, ctx.userId).map((t) => t.slug),
        ]),
      );
      const [theme] = insertThemes(
        ctx.db,
        ctx.userId,
        [{ slug, name, description: "", examples: [] }],
        "user",
      );
      afterThemesEdited(ctx.db, ctx.userId);
      return { id: theme?.id ?? 0, name };
    }),

  rename: protectedProcedure
    .input(z.object({ themeId: themeIdSchema, name: themeNameSchema }))
    .mutation(({ ctx, input }) => {
      requireTheme(ctx.db, ctx.userId, input.themeId);
      const name = validThemeName(
        ctx.db,
        ctx.userId,
        input.name,
        input.themeId,
      );
      touchThemes(ctx.db, ctx.userId, [input.themeId], { name });
      return afterThemesEdited(ctx.db, ctx.userId);
    }),

  /**
   * What goes in a theme, in the user's words: the LLM reads it to sort the
   * videos, so the recent ones are sorted again.
   */
  describe: protectedProcedure
    .input(
      z.object({
        themeId: themeIdSchema,
        description: z.string().max(THEME_DESCRIPTION_MAX_LENGTH),
      }),
    )
    .mutation(({ ctx, input }) => {
      requireTheme(ctx.db, ctx.userId, input.themeId);
      touchThemes(ctx.db, ctx.userId, [input.themeId], {
        description: input.description.replace(/\s+/g, " ").trim(),
      });
      return afterThemesEdited(ctx.db, ctx.userId);
    }),

  setHidden: protectedProcedure
    .input(z.object({ themeId: themeIdSchema, hidden: z.boolean() }))
    .mutation(({ ctx, input }) => {
      requireTheme(ctx.db, ctx.userId, input.themeId);
      touchThemes(ctx.db, ctx.userId, [input.themeId], {
        hiddenOnHome: input.hidden,
      });
      return afterChange(ctx.userId);
    }),

  /** Swaps a theme with its neighbour; the whole order becomes manual. */
  move: protectedProcedure
    .input(
      z.object({ themeId: themeIdSchema, direction: z.enum(["up", "down"]) }),
    )
    .mutation(({ ctx, input }) => {
      const order = rankedThemes(ctx.db, ctx.userId).ranked.map(
        (theme) => theme.id,
      );
      const index = order.indexOf(input.themeId);
      if (index === -1) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Theme not found" });
      }
      const target = input.direction === "up" ? index - 1 : index + 1;
      const neighbour = order[target];
      if (neighbour === undefined) return afterChange(ctx.userId);
      order[target] = input.themeId;
      order[index] = neighbour;
      saveThemeOrder(ctx.db, ctx.userId, order);
      touchThemes(ctx.db, ctx.userId, [input.themeId]);
      return afterChange(ctx.userId);
    }),

  /** Puts the order back to what the user watches most. */
  resetOrder: protectedProcedure.mutation(({ ctx }) => {
    touchThemes(
      ctx.db,
      ctx.userId,
      listUserThemes(ctx.db, ctx.userId)
        .filter((theme) => theme.position !== null)
        .map((theme) => theme.id),
      { position: null },
    );
    return afterChange(ctx.userId);
  }),

  merge: protectedProcedure
    .input(z.object({ fromId: themeIdSchema, intoId: themeIdSchema }))
    .mutation(({ ctx, input }) => {
      if (input.fromId === input.intoId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Pick another theme to merge into",
        });
      }
      requireTheme(ctx.db, ctx.userId, input.fromId);
      requireTheme(ctx.db, ctx.userId, input.intoId);
      mergeThemes(ctx.db, ctx.userId, input.fromId, input.intoId);
      return afterThemesEdited(ctx.db, ctx.userId);
    }),

  /** Deletes a theme; its channels go to Other. */
  delete: protectedProcedure
    .input(z.object({ themeId: themeIdSchema }))
    .mutation(({ ctx, input }) => {
      requireTheme(ctx.db, ctx.userId, input.themeId);
      deleteTheme(ctx.db, ctx.userId, input.themeId);
      return afterThemesEdited(ctx.db, ctx.userId);
    }),

  /**
   * Asks the LLM for themes again. The user's themes and hand-placed channels
   * stay and are given to the LLM as fixed themes.
   */
  rebuild: protectedProcedure.mutation(({ ctx }) => {
    if (!isLlmEnabled()) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Set LLM_BASE_URL and LLM_MODEL to build themes",
      });
    }
    if (isThemePassRunning(ctx.userId)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Themes are already being built",
      });
    }
    const cleared = clearAiThemes(ctx.db, ctx.userId);
    clearDiscoverySearches(ctx.db, ctx.userId);
    scheduleThemePass(ctx.db, ctx.userId, {
      rebuild: true,
      force: true,
      trigger: "rebuild",
    });
    afterChange(ctx.userId);
    return cleared;
  }),
});
