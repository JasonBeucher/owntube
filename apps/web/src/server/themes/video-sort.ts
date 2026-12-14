import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { AppDb } from "@/server/db/client";
import { LlmInvalidAnswerError } from "@/server/errors/llm-unavailable";
import type { ThemeRunDetail, VideoRunDetail } from "@/server/themes/activity";
import { askLlm } from "@/server/themes/pipeline";
import {
  buildVideoClassificationMessages,
  type ThemeForPrompt,
  type VideoForPrompt,
  videoClassificationKey,
} from "@/server/themes/prompts";
import {
  classificationAnswerSchema,
  normalizeVideoTheme,
} from "@/server/themes/responses";
import {
  listSubscribedChannels,
  listUserThemes,
  nowUnix,
  readChannelThemes,
  type ThemeRow,
} from "@/server/themes/store";
import { latestLongVideos } from "@/server/themes/theme-videos";
import {
  countPendingThemeVideos,
  type PendingVideo,
  pendingThemeVideos,
  pruneThemeVideos,
  rememberThemeVideos,
  saveVideoThemes,
  sortedVideoThemes,
  themesVersion,
} from "@/server/themes/video-themes";

/**
 * One run of the video sorting for a user: the latest videos of every
 * subscription are noted (at most every six hours), then the noted videos
 * waiting for a theme go to the LLM by batches of 30, newest first. A run
 * stops after a few hundred videos so theme passes are not kept waiting;
 * the scheduler starts another while some are left.
 */

const BATCH_SIZE = 30;
/**
 * The model reasons before it answers: a batch of 30 took about 2,500
 * tokens in production, too close to a 3,000 cap that would cut the JSON.
 */
const VIDEO_SORT_MAX_TOKENS = 8000;
const RUN_MAX_VIDEOS = 600;
const SCAN_INTERVAL_SEC = 6 * 3600;
/** Channel pages the subscriptions feed cached recently spare an RSS read. */
const SCAN_PAGE_MAX_AGE_SEC = 6 * 3600;
const SCAN_VIDEOS_PER_CHANNEL = 4;
const SCAN_MAX_VIDEO_AGE_SEC = 30 * 24 * 3600;
const SCAN_CONCURRENCY = 8;

const lastScanAt = new Map<number, number>();

export type VideoSortProgress = { done: number; total: number };

export type VideoSortResult = {
  sorted: number;
  /** Videos still waiting under the current themes. */
  remaining: number;
  /** Videos the LLM gave no usable answer for, left for a later run. */
  skipped: number;
};

/**
 * Notes the latest videos of every subscription, at most every six hours:
 * with hundreds of subscriptions, most are read from RSS. The channels shown
 * in the home rows are noted on each build anyway.
 */
async function noteSubscriptionVideos(
  db: AppDb,
  userId: number,
): Promise<void> {
  const now = nowUnix();
  if (now - (lastScanAt.get(userId) ?? 0) < SCAN_INTERVAL_SEC) return;
  lastScanAt.set(userId, now);
  const channels = listSubscribedChannels(db, userId);
  const lists = await mapWithConcurrency(
    channels,
    SCAN_CONCURRENCY,
    (channel) =>
      latestLongVideos(db, channel.channelId, {
        maxPageAgeSec: SCAN_PAGE_MAX_AGE_SEC,
      }).catch(() => []),
  );
  const recent = lists.flatMap((videos) =>
    videos
      .filter(
        (video) =>
          video.publishedAt === undefined ||
          now - video.publishedAt <= SCAN_MAX_VIDEO_AGE_SEC,
      )
      .slice(0, SCAN_VIDEOS_PER_CHANNEL),
  );
  rememberThemeVideos(db, userId, recent);
  pruneThemeVideos(db, userId);
}

function promptThemes(themeRows: readonly ThemeRow[]): ThemeForPrompt[] {
  return themeRows.map((theme) => ({
    slug: theme.slug,
    name: theme.name,
    description: theme.description,
    examples: [],
  }));
}

/** Slugs of the themes each classified channel is in, main one first. */
function channelThemeSlugs(
  db: AppDb,
  userId: number,
  themeRows: readonly ThemeRow[],
): Map<string, string[]> {
  const slugById = new Map(themeRows.map((theme) => [theme.id, theme.slug]));
  const slugs = new Map<string, string[]>();
  for (const row of readChannelThemes(db, userId)) {
    const list = [row.themeId, row.secondaryThemeId].flatMap((themeId) => {
      const slug = themeId === null ? undefined : slugById.get(themeId);
      return slug ? [slug] : [];
    });
    if (list.length > 0) slugs.set(row.channelId, list);
  }
  return slugs;
}

/** A video of the Activity page; without `to`, the LLM gave no answer. */
function videoDetail({ video }: PendingVideo): VideoRunDetail {
  return {
    type: "video",
    channel: video.channelName?.trim() || "Unknown channel",
    title: video.title,
  };
}

function promptVideo(
  { video }: PendingVideo,
  channelThemes: ReadonlyMap<string, readonly string[]>,
): VideoForPrompt {
  return {
    channel: video.channelName?.trim() || "chaîne inconnue",
    channelThemes: channelThemes.get(video.channelId ?? "") ?? [],
    title: video.title,
    durationSeconds:
      video.durationSeconds && video.durationSeconds > 0
        ? video.durationSeconds
        : null,
    live: video.isLive === true,
  };
}

export async function runVideoSort(
  db: AppDb,
  userId: number,
  options: {
    maxVideos?: number;
    onProgress?: (progress: VideoSortProgress) => void;
    /** What each batch did, for the Activity page. */
    onDetails?: (details: ThemeRunDetail[]) => void;
  } = {},
): Promise<VideoSortResult> {
  await noteSubscriptionVideos(db, userId);
  const maxVideos = options.maxVideos ?? RUN_MAX_VIDEOS;
  const skipped = new Set<string>();
  let sorted = 0;
  while (sorted + skipped.size < maxVideos) {
    const themeRows = listUserThemes(db, userId);
    if (themeRows.length === 0) break;
    const version = themesVersion(themeRows);
    const batch = pendingThemeVideos(
      db,
      userId,
      version,
      BATCH_SIZE + skipped.size,
    )
      .filter((pending) => !skipped.has(pending.videoId))
      .slice(0, BATCH_SIZE);
    if (batch.length === 0) break;
    options.onProgress?.({
      done: sorted,
      total: sorted + countPendingThemeVideos(db, userId, version),
    });

    const channelThemes = channelThemeSlugs(db, userId, themeRows);
    let answer: Record<string, unknown>;
    try {
      answer = await askLlm(
        buildVideoClassificationMessages(
          promptThemes(themeRows),
          batch.map((pending) => promptVideo(pending, channelThemes)),
        ),
        classificationAnswerSchema,
        { purpose: "themes.videos", maxTokens: VIDEO_SORT_MAX_TOKENS },
      );
    } catch (error) {
      if (!(error instanceof LlmInvalidAnswerError)) throw error;
      for (const pending of batch) skipped.add(pending.videoId);
      options.onDetails?.(batch.map((pending) => videoDetail(pending)));
      continue;
    }
    // Themes edited while the LLM answered: the answer maps onto the themes
    // that exist now; the old signature makes those videos sorted again.
    const themesNow = listUserThemes(db, userId);
    const idBySlug = new Map(themesNow.map((theme) => [theme.slug, theme.id]));
    const nameById = new Map(themesNow.map((theme) => [theme.id, theme.name]));
    const themeName = (themeId: number | null) =>
      themeId === null ? null : (nameById.get(themeId) ?? null);
    const before = sortedVideoThemes(
      db,
      userId,
      batch.map((pending) => pending.videoId),
    );
    const validSlugs = new Set(idBySlug.keys());
    const answers: { videoId: string; themeId: number | null }[] = [];
    const details: ThemeRunDetail[] = [];
    batch.forEach((pending, index) => {
      const slug = normalizeVideoTheme(
        answer[videoClassificationKey(index)],
        validSlugs,
      );
      if (slug === undefined) {
        skipped.add(pending.videoId);
        details.push(videoDetail(pending));
        return;
      }
      const themeId = slug === null ? null : (idBySlug.get(slug) ?? null);
      answers.push({ videoId: pending.videoId, themeId });
      const previous = before.get(pending.videoId);
      details.push({
        ...videoDetail(pending),
        ...(previous !== undefined ? { from: themeName(previous) } : {}),
        to: themeName(themeId),
      });
    });
    saveVideoThemes(db, userId, answers, version);
    options.onDetails?.(details);
    sorted += answers.length;
  }
  const remaining = countPendingThemeVideos(
    db,
    userId,
    themesVersion(listUserThemes(db, userId)),
  );
  return { sorted, remaining, skipped: skipped.size };
}

/** Test hook: lets the next run note the subscriptions again. */
export function resetVideoSortScans(): void {
  lastScanAt.clear();
}
