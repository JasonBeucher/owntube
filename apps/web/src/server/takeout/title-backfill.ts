import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { logger } from "@/lib/logger";
import type { AppDb } from "@/server/db/client";
import { interactions, playlistItems, playlists } from "@/server/db/schema";
import { RateLimitExceededError } from "@/server/errors/rate-limit-exceeded";
import { fetchVideoDetail } from "@/server/services/proxy";
import { getUserProxyOverrides } from "@/server/settings/profile";

/**
 * Takeout playlists list video ids only. Playlist rows and saved or liked
 * videos without a title get it from the video sources, one video at a time,
 * spaced so that browsing keeps most of the shared upstream budget.
 */
const LOOKUP_SPACING_MS = 6_000;
const RATE_LIMITED_PAUSE_MS = 60_000;
/** Failures in a row that point to the sources being down, not to gone videos. */
const MAX_FAILURES_IN_ROW = 5;
const OUTAGE_COOLDOWN_MS = 15 * 60_000;

const runningUsers = new Set<number>();
/** When a user's backfill may start again after the sources looked down. */
const resumeAfter = new Map<number, number>();
/** Videos no source could describe (deleted, private): skipped until restart. */
const unavailableVideos = new Set<string>();

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

/** Videos of the user's playlists and saved, liked or disliked lists that have no title yet. */
export function untitledVideoIds(db: AppDb, userId: number): string[] {
  const inPlaylists = db
    .selectDistinct({ videoId: playlistItems.videoId })
    .from(playlistItems)
    .innerJoin(playlists, eq(playlists.id, playlistItems.playlistId))
    .where(and(eq(playlists.userId, userId), isNull(playlistItems.videoTitle)))
    .all();
  const inInteractions = db
    .selectDistinct({ videoId: interactions.videoId })
    .from(interactions)
    .where(
      and(eq(interactions.userId, userId), isNull(interactions.videoTitle)),
    )
    .all();
  const videoIds = new Set(
    [...inPlaylists, ...inInteractions].map((row) => row.videoId),
  );
  return [...videoIds].filter((videoId) => !unavailableVideos.has(videoId));
}

type VideoMeta = { title: string; channelName?: string; channelId?: string };

/** Writes a video's title on every untitled row of the user that lists it. */
export function applyVideoTitle(
  db: AppDb,
  userId: number,
  videoId: string,
  meta: VideoMeta,
): void {
  const channelName = meta.channelName?.trim() || null;
  const channelId = meta.channelId?.trim() || null;
  db.update(playlistItems)
    .set({
      videoTitle: meta.title,
      channelName: sql`coalesce(${playlistItems.channelName}, ${channelName})`,
      channelId: sql`coalesce(${playlistItems.channelId}, ${channelId})`,
    })
    .where(
      and(
        eq(playlistItems.videoId, videoId),
        isNull(playlistItems.videoTitle),
        inArray(
          playlistItems.playlistId,
          db
            .select({ id: playlists.id })
            .from(playlists)
            .where(eq(playlists.userId, userId)),
        ),
      ),
    )
    .run();
  db.update(interactions)
    .set({
      videoTitle: meta.title,
      channelName: sql`coalesce(${interactions.channelName}, ${channelName})`,
      channelId: sql`coalesce(${interactions.channelId}, ${channelId})`,
    })
    .where(
      and(
        eq(interactions.userId, userId),
        eq(interactions.videoId, videoId),
        isNull(interactions.videoTitle),
      ),
    )
    .run();
}

/**
 * Random order, so a run of deleted videos (old playlists hold many) rarely
 * looks like the sources being down.
 */
function shuffled<T>(items: T[]): T[] {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [items[index], items[other]] = [items[other] as T, items[index] as T];
  }
  return items;
}

async function backfill(db: AppDb, userId: number): Promise<void> {
  const overrides = getUserProxyOverrides(db, userId);
  const failedInRow: string[] = [];
  let queue = shuffled(untitledVideoIds(db, userId));
  while (queue.length > 0) {
    for (const videoId of queue) {
      await pause(LOOKUP_SPACING_MS);
      try {
        const detail = await fetchVideoDetail(db, { videoId }, overrides);
        const title = detail.title.trim();
        if (!title) {
          unavailableVideos.add(videoId);
          continue;
        }
        applyVideoTitle(db, userId, videoId, { ...detail, title });
        failedInRow.length = 0;
      } catch (error) {
        if (error instanceof RateLimitExceededError) {
          // Left untitled, the video comes back on the next pass.
          await pause(RATE_LIMITED_PAUSE_MS);
          continue;
        }
        unavailableVideos.add(videoId);
        failedInRow.push(videoId);
        if (failedInRow.length >= MAX_FAILURES_IN_ROW) {
          // Likely an outage: those videos get another chance later.
          for (const failed of failedInRow) unavailableVideos.delete(failed);
          resumeAfter.set(userId, Date.now() + OUTAGE_COOLDOWN_MS);
          logger.warn("takeout.title_backfill_paused", { userId });
          return;
        }
      }
    }
    queue = shuffled(untitledVideoIds(db, userId));
  }
}

/**
 * Starts filling missing titles for a user in the background, unless it is
 * already running or paused after an outage. Safe to call on every read of
 * a list.
 */
export function scheduleTitleBackfill(db: AppDb, userId: number): void {
  if (runningUsers.has(userId)) return;
  if ((resumeAfter.get(userId) ?? 0) > Date.now()) return;
  runningUsers.add(userId);
  void backfill(db, userId)
    .catch((error: unknown) => {
      logger.warn("takeout.title_backfill_failed", {
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    })
    .finally(() => runningUsers.delete(userId));
}
