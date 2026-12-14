import { eq } from "drizzle-orm";
import { z } from "zod";
import { stripRestrictedListVideos } from "@/lib/feed-exclude-restricted";
import { logger } from "@/lib/logger";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { AppDb } from "@/server/db/client";
import { videoCache } from "@/server/db/schema";
import { chatJson, isLlmEnabled } from "@/server/llm/client";
import { watchedVideoIds } from "@/server/recommendation/watched-videos";
import { searchVideos } from "@/server/services/proxy";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import {
  getUserProxyOverrides,
  getUserSettings,
} from "@/server/settings/profile";
import {
  recordThemeRun,
  type ThemeRunRecorder,
  type ThemeRunSummary,
} from "@/server/themes/activity";
import {
  buildDiscoveryMessages,
  type DiscoverySearch,
  discoveryAnswerSchema,
  normalizeDiscoverySearches,
  pickDiscoveryVideos,
} from "@/server/themes/discovery-pick";
import { toPromptThemes } from "@/server/themes/pipeline";
import {
  pickHomeThemes,
  rankThemes,
  themeWeights,
} from "@/server/themes/ranking";
import {
  readThemeRowsCache,
  writeThemeRowsCache,
} from "@/server/themes/rows-cache";
import { isThemePassRunning } from "@/server/themes/scheduler";
import {
  channelWatchWeights,
  dislikedVideoIds,
  listSubscribedChannels,
  listUserThemes,
  nowUnix,
  readChannelThemes,
  watchedChannelIds,
} from "@/server/themes/store";
import {
  isRecentSuggestion,
  rememberThemeVideos,
} from "@/server/themes/video-themes";

/**
 * The Discover row. The searches come from the local LLM once a day, in the
 * background (the home page never waits for it); the videos come from those
 * searches on the video sources, through the usual search cache.
 */

const SEARCHES_TTL_SEC = 24 * 3600;
const PROMPT_THEMES = 6;
const PROMPT_KNOWN_CHANNELS = 60;
const MIN_THEMES = 3;
const RESULTS_PER_SEARCH = 20;
const SEARCH_CONCURRENCY = 3;
/** Discovery videos handed to the video sorting, for the theme rows. */
const SORTED_DISCOVERY_VIDEOS = 60;
const ROWS_CACHE_NAME = "discovery";

const cachedSearchesSchema = z.object({
  version: z.literal(1),
  searches: z.array(
    z.object({ query: z.string(), themeSlug: z.string().nullable() }),
  ),
});

const generating = new Set<number>();

function searchesCacheKey(userId: number): string {
  return `discovery:v1:user:${userId}`;
}

function readSearches(
  db: AppDb,
  userId: number,
): { searches: DiscoverySearch[]; fresh: boolean } | null {
  const row = db
    .select()
    .from(videoCache)
    .where(eq(videoCache.cacheKey, searchesCacheKey(userId)))
    .get();
  if (!row) return null;
  try {
    const parsed = cachedSearchesSchema.safeParse(JSON.parse(row.payloadJson));
    if (!parsed.success) return null;
    return { searches: parsed.data.searches, fresh: row.expiresAt > nowUnix() };
  } catch {
    return null;
  }
}

function writeSearches(
  db: AppDb,
  userId: number,
  searches: readonly DiscoverySearch[],
): void {
  const now = nowUnix();
  const values = {
    cacheKey: searchesCacheKey(userId),
    source: "local",
    kind: "discovery",
    payloadJson: JSON.stringify({ version: 1, searches }),
    fetchedAt: now,
    expiresAt: now + SEARCHES_TTL_SEC,
  };
  db.insert(videoCache)
    .values(values)
    .onConflictDoUpdate({
      target: videoCache.cacheKey,
      set: {
        payloadJson: values.payloadJson,
        fetchedAt: values.fetchedAt,
        expiresAt: values.expiresAt,
      },
    })
    .run();
}

/** Forgets the searches, so the next visit asks the LLM again. */
export function clearDiscoverySearches(db: AppDb, userId: number): void {
  db.delete(videoCache)
    .where(eq(videoCache.cacheKey, searchesCacheKey(userId)))
    .run();
}

async function generateSearches(
  db: AppDb,
  userId: number,
  recorder: ThemeRunRecorder,
): Promise<{ value: undefined; summary: ThemeRunSummary }> {
  const assignments = readChannelThemes(db, userId);
  const weights = channelWatchWeights(db, userId, nowUnix());
  const topThemes = pickHomeThemes(
    rankThemes(listUserThemes(db, userId), themeWeights(assignments, weights)),
    PROMPT_THEMES,
  );
  if (topThemes.length < MIN_THEMES) return { value: undefined, summary: {} };
  const channels = listSubscribedChannels(db, userId);
  const names = new Map(
    channels.map((channel) => [channel.channelId, channel.name]),
  );
  const known = channels
    .filter((channel) => channel.name && channel.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, PROMPT_KNOWN_CHANNELS)
    .map((channel) => channel.name as string);
  const answer = await chatJson(
    buildDiscoveryMessages(
      toPromptThemes(topThemes, assignments, names),
      known,
    ),
    discoveryAnswerSchema,
    {
      purpose: "themes.discovery",
      temperature: 0.7,
      reasoningEffort: "low",
      maxTokens: 3000,
    },
  );
  const searches = normalizeDiscoverySearches(
    answer,
    new Set(topThemes.map((theme) => theme.slug)),
  );
  if (searches.length > 0) writeSearches(db, userId, searches);
  const themeNames = new Map(
    topThemes.map((theme) => [theme.slug, theme.name]),
  );
  recorder.addDetails(
    searches.map((search) => ({
      type: "search",
      query: search.query,
      theme:
        search.themeSlug !== null
          ? (themeNames.get(search.themeSlug) ?? null)
          : null,
    })),
  );
  return { value: undefined, summary: { searches: searches.length } };
}

export function isGeneratingSearches(userId: number): boolean {
  return generating.has(userId);
}

/** Asks the LLM for new searches in the background, once at a time. */
function scheduleSearchGeneration(db: AppDb, userId: number): void {
  if (generating.has(userId) || isThemePassRunning(userId)) return;
  generating.add(userId);
  void recordThemeRun(db, userId, "discovery", "daily", (recorder) =>
    generateSearches(db, userId, recorder),
  )
    .catch((error) =>
      logger.warn("themes.discovery_failed", {
        userId,
        error: error instanceof Error ? error.message : String(error),
      }),
    )
    .finally(() => generating.delete(userId));
}

/**
 * Videos of the Discover row; empty until the first searches are ready, or
 * when the server has no local LLM.
 */
export async function buildDiscoveryRow(
  db: AppDb,
  userId: number,
  limit: number,
): Promise<UnifiedVideo[]> {
  if (!isLlmEnabled()) return [];
  const cached = readThemeRowsCache<UnifiedVideo[]>(userId, ROWS_CACHE_NAME);
  if (cached) return cached;
  const stored = readSearches(db, userId);
  if (!stored?.fresh) scheduleSearchGeneration(db, userId);
  if (!stored || stored.searches.length === 0) return [];

  const overrides = getUserProxyOverrides(db, userId);
  const results = await mapWithConcurrency(
    stored.searches,
    SEARCH_CONCURRENCY,
    async (search) => {
      try {
        const result = await searchVideos(
          db,
          { q: search.query, limit: RESULTS_PER_SEARCH },
          overrides,
        );
        return { query: search.query, videos: result.videos };
      } catch (error) {
        logger.debug("themes.discovery_search_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        return { query: search.query, videos: [] };
      }
    },
  );
  const settings = getUserSettings(db, userId);
  const visible = settings.hideRestrictedVideos
    ? results.map((result) => ({
        query: result.query,
        videos: stripRestrictedListVideos(result.videos),
      }))
    : results;
  const channelIds = new Set<string>([
    ...listSubscribedChannels(db, userId).map((channel) => channel.channelId),
    ...watchedChannelIds(db, userId),
    ...settings.blockedRecommendationChannels,
  ]);
  const foundIds = visible.flatMap((result) =>
    result.videos.map((video) => video.videoId),
  );
  const videoIds = new Set([
    ...watchedVideoIds(db, userId, foundIds),
    ...dislikedVideoIds(db, userId, foundIds),
  ]);
  // The pick goes round the searches, so its head is the row's own pick.
  const picked = pickDiscoveryVideos(
    visible,
    { channelIds, videoIds },
    Math.max(limit, SORTED_DISCOVERY_VIDEOS),
  );
  // Only recent ones can join a theme row.
  rememberThemeVideos(
    db,
    userId,
    picked.filter((video) => isRecentSuggestion(video, nowUnix())),
  );
  const videos = picked.slice(0, limit);
  writeThemeRowsCache(userId, ROWS_CACHE_NAME, videos);
  return videos;
}
