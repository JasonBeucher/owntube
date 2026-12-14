import { createHash } from "node:crypto";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { AppDb } from "@/server/db/client";
import { videoThemes } from "@/server/db/schema";
import { isLikelyShortVideo } from "@/server/recommendation/scoring";
import {
  type UnifiedVideo,
  unifiedVideoSchema,
} from "@/server/services/proxy.types";
import { nowUnix, type ThemeRow } from "@/server/themes/store";

/**
 * The videos the home page may show, each with its own theme: a channel that
 * mixes produced videos and game streams has them in two rows. Sources note
 * the videos they serve; the LLM sorts them in the background (`video-sort`).
 */

/** A video unseen by every source for this long leaves the table. */
const UNSEEN_PRUNE_SEC = 30 * 24 * 3600;
/** A video noted again within this delay is not written again. */
const RENOTE_AFTER_SEC = 30 * 60;
/**
 * After the themes change, only videos this recent are sorted again: older
 * ones keep their theme, so a rename doesn't send weeks of videos back to
 * the LLM.
 */
const RESORT_MAX_AGE_SEC = 14 * 24 * 3600;
/** Rows per write, well under SQLite's bound-parameter limit. */
const WRITE_CHUNK_SIZE = 200;

/**
 * Raised when the sorting prompt changes, so the recent videos are sorted
 * again under the new rules (2: the channel's themes as the default).
 */
const VIDEO_SORT_RULES = 2;

const notedAt = new Map<number, Map<string, number>>();

/**
 * Signature of what the LLM reads of the themes (names and descriptions). A
 * video sorted under another signature is sorted again, newest first; its
 * old theme stays in use meanwhile.
 */
export function themesVersion(themeRows: readonly ThemeRow[]): string {
  const parts = [...themeRows]
    .sort((a, b) => a.id - b.id)
    .map((theme) => [theme.id, theme.name, theme.description]);
  return createHash("sha1")
    .update(JSON.stringify([VIDEO_SORT_RULES, parts]))
    .digest("hex")
    .slice(0, 16);
}

/**
 * Videos of channels the user doesn't follow (recommended or discovered)
 * join the home rows while this recent: the rows are about what's new, and
 * a search can bring back an episode from years ago.
 */
export const SUGGESTION_MAX_AGE_SEC = 30 * 24 * 3600;

export function isRecentSuggestion(
  video: UnifiedVideo,
  nowSec: number,
): boolean {
  return (
    video.publishedAt !== undefined &&
    nowSec - video.publishedAt <= SUGGESTION_MAX_AGE_SEC
  );
}

function sortable(video: UnifiedVideo): boolean {
  return (
    video.videoId.length > 0 && !video.isUpcoming && !isLikelyShortVideo(video)
  );
}

/**
 * Notes videos a source served so the LLM sorts them. Shorts and upcoming
 * premieres are left out; a video noted recently is skipped.
 */
export function rememberThemeVideos(
  db: AppDb,
  userId: number,
  videos: readonly UnifiedVideo[],
): number {
  const now = nowUnix();
  const recent = notedAt.get(userId) ?? new Map<string, number>();
  notedAt.set(userId, recent);
  const fresh = new Map<string, UnifiedVideo>();
  for (const video of videos) {
    if (!sortable(video)) continue;
    if (now - (recent.get(video.videoId) ?? 0) < RENOTE_AFTER_SEC) continue;
    fresh.set(video.videoId, video);
  }
  if (fresh.size === 0) return 0;
  const rows = [...fresh.values()].map((video) => ({
    userId,
    videoId: video.videoId,
    channelId: video.channelId ?? null,
    videoJson: JSON.stringify(video),
    publishedAt: video.publishedAt ?? null,
    seenAt: now,
  }));
  db.transaction((tx) => {
    for (let start = 0; start < rows.length; start += WRITE_CHUNK_SIZE) {
      tx.insert(videoThemes)
        .values(rows.slice(start, start + WRITE_CHUNK_SIZE))
        .onConflictDoUpdate({
          target: [videoThemes.userId, videoThemes.videoId],
          set: {
            channelId: sql`coalesce(excluded.channel_id, ${videoThemes.channelId})`,
            videoJson: sql`excluded.video_json`,
            publishedAt: sql`coalesce(excluded.published_at, ${videoThemes.publishedAt})`,
            seenAt: sql`excluded.seen_at`,
          },
        })
        .run();
    }
  });
  for (const videoId of fresh.keys()) recent.set(videoId, now);
  return fresh.size;
}

export type PendingVideo = { videoId: string; video: UnifiedVideo };

function parseVideo(json: string): UnifiedVideo | null {
  try {
    const parsed = unifiedVideoSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function needsSorting(userId: number, version: string) {
  return and(
    eq(videoThemes.userId, userId),
    or(
      isNull(videoThemes.classifiedAt),
      and(
        or(
          isNull(videoThemes.themesVersion),
          ne(videoThemes.themesVersion, version),
        ),
        gte(videoThemes.publishedAt, nowUnix() - RESORT_MAX_AGE_SEC),
      ),
    ),
  );
}

/** Videos to sort under the current themes, newest first. */
export function pendingThemeVideos(
  db: AppDb,
  userId: number,
  version: string,
  limit: number,
): PendingVideo[] {
  return db
    .select({ videoId: videoThemes.videoId, videoJson: videoThemes.videoJson })
    .from(videoThemes)
    .where(needsSorting(userId, version))
    .orderBy(
      sql`${videoThemes.classifiedAt} IS NOT NULL`,
      desc(videoThemes.publishedAt),
      desc(videoThemes.seenAt),
    )
    .limit(limit)
    .all()
    .flatMap((row) => {
      const video = parseVideo(row.videoJson);
      return video ? [{ videoId: row.videoId, video }] : [];
    });
}

/**
 * A channel moved by hand gives its videos a new default theme: its recent
 * videos are sorted again, keeping their theme meanwhile.
 */
export function resortChannelVideos(
  db: AppDb,
  userId: number,
  channelId: string,
): number {
  return db
    .update(videoThemes)
    .set({ themesVersion: null })
    .where(
      and(
        eq(videoThemes.userId, userId),
        eq(videoThemes.channelId, channelId),
        isNotNull(videoThemes.classifiedAt),
        gte(videoThemes.publishedAt, nowUnix() - RESORT_MAX_AGE_SEC),
      ),
    )
    .run().changes;
}

/** Videos the LLM has sorted, whatever their theme. */
export function countSortedThemeVideos(db: AppDb, userId: number): number {
  return (
    db
      .select({ count: sql<number>`count(*)` })
      .from(videoThemes)
      .where(
        and(
          eq(videoThemes.userId, userId),
          isNotNull(videoThemes.classifiedAt),
        ),
      )
      .get()?.count ?? 0
  );
}

export function countPendingThemeVideos(
  db: AppDb,
  userId: number,
  version: string,
): number {
  return (
    db
      .select({ count: sql<number>`count(*)` })
      .from(videoThemes)
      .where(needsSorting(userId, version))
      .get()?.count ?? 0
  );
}

/** Stores the LLM's answer; a null theme is the "Other" group. */
export function saveVideoThemes(
  db: AppDb,
  userId: number,
  sorted: readonly { videoId: string; themeId: number | null }[],
  version: string,
): void {
  const now = nowUnix();
  db.transaction((tx) => {
    for (const { videoId, themeId } of sorted) {
      tx.update(videoThemes)
        .set({ themeId, classifiedAt: now, themesVersion: version })
        .where(
          and(eq(videoThemes.userId, userId), eq(videoThemes.videoId, videoId)),
        )
        .run();
    }
  });
}

/** Theme of each sorted video among `videoIds` (null: Other). */
export function sortedVideoThemes(
  db: AppDb,
  userId: number,
  videoIds: readonly string[],
): Map<string, number | null> {
  const out = new Map<string, number | null>();
  const unique = [...new Set(videoIds)];
  for (let start = 0; start < unique.length; start += WRITE_CHUNK_SIZE) {
    const rows = db
      .select({ videoId: videoThemes.videoId, themeId: videoThemes.themeId })
      .from(videoThemes)
      .where(
        and(
          eq(videoThemes.userId, userId),
          isNotNull(videoThemes.classifiedAt),
          inArray(
            videoThemes.videoId,
            unique.slice(start, start + WRITE_CHUNK_SIZE),
          ),
        ),
      )
      .all();
    for (const row of rows) out.set(row.videoId, row.themeId);
  }
  return out;
}

export type SortedThemeVideo = { themeId: number; video: UnifiedVideo };

/** Videos the LLM put in one of `themeIds`, newest first. */
export function videosSortedInto(
  db: AppDb,
  userId: number,
  themeIds: readonly number[],
): SortedThemeVideo[] {
  if (themeIds.length === 0) return [];
  return db
    .select({ themeId: videoThemes.themeId, videoJson: videoThemes.videoJson })
    .from(videoThemes)
    .where(
      and(
        eq(videoThemes.userId, userId),
        isNotNull(videoThemes.classifiedAt),
        inArray(videoThemes.themeId, [...themeIds]),
      ),
    )
    .orderBy(desc(videoThemes.publishedAt))
    .all()
    .flatMap((row) => {
      const video = parseVideo(row.videoJson);
      return video && row.themeId !== null
        ? [{ themeId: row.themeId, video }]
        : [];
    });
}

/** Drops the videos no source served for a month. */
export function pruneThemeVideos(db: AppDb, userId: number): number {
  return db
    .delete(videoThemes)
    .where(
      and(
        eq(videoThemes.userId, userId),
        lt(videoThemes.seenAt, nowUnix() - UNSEEN_PRUNE_SEC),
      ),
    )
    .run().changes;
}

/** Test hook: forgets which videos were noted recently. */
export function resetNotedThemeVideos(): void {
  notedAt.clear();
}
