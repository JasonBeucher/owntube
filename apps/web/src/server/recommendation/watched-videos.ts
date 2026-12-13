import { and, desc, eq, inArray } from "drizzle-orm";
import type { AppDb } from "@/server/db/client";
import { watchHistory } from "@/server/db/schema";
import { collectUserSignals } from "@/server/recommendation/signals";

/**
 * Row cap for the exclusion query. Most recent first: with a large imported
 * history (YouTube takeout can exceed 30k rows), an unordered cap would keep
 * an arbitrary old slice and let recently watched videos back into the feeds.
 */
const MAX_WATCHED_ROWS = 50_000;
/** Ids per lookup, well under SQLite's bound-parameter limit. */
const LOOKUP_CHUNK_SIZE = 500;

/** Video ids to exclude from personalized Shorts / home feeds (all-time history + dislikes). */
export function loadWatchedVideoIdsForRecommendations(
  db: AppDb,
  userId: number,
): Set<string> {
  const watchedRows = db
    .select({ videoId: watchHistory.videoId })
    .from(watchHistory)
    .where(and(eq(watchHistory.userId, userId), eq(watchHistory.isDeleted, 0)))
    .orderBy(desc(watchHistory.startedAt))
    .limit(MAX_WATCHED_ROWS)
    .all();
  const watchedEver = new Set(watchedRows.map((r) => r.videoId));
  const signals = collectUserSignals(db, userId);
  for (const id of signals.dislikedVideoIds) {
    watchedEver.add(id);
  }
  return watchedEver;
}

/**
 * The videos among `videoIds` the user watched, from the whole history. A
 * feed checks its candidates this way rather than loading the history, which
 * an imported Takeout can grow past 100k rows.
 */
export function watchedVideoIds(
  db: AppDb,
  userId: number,
  videoIds: Iterable<string>,
): Set<string> {
  const candidates = [...new Set(videoIds)];
  const watched = new Set<string>();
  for (let start = 0; start < candidates.length; start += LOOKUP_CHUNK_SIZE) {
    const rows = db
      .select({ videoId: watchHistory.videoId })
      .from(watchHistory)
      .where(
        and(
          eq(watchHistory.userId, userId),
          eq(watchHistory.isDeleted, 0),
          inArray(
            watchHistory.videoId,
            candidates.slice(start, start + LOOKUP_CHUNK_SIZE),
          ),
        ),
      )
      .all();
    for (const row of rows) watched.add(row.videoId);
  }
  return watched;
}

/**
 * Every video the user watched, for the home pool built in the background,
 * which also needs it before its candidates are known (related videos).
 */
export function allWatchedVideoIds(db: AppDb, userId: number): Set<string> {
  return new Set(
    db
      .selectDistinct({ videoId: watchHistory.videoId })
      .from(watchHistory)
      .where(
        and(eq(watchHistory.userId, userId), eq(watchHistory.isDeleted, 0)),
      )
      .all()
      .map((row) => row.videoId),
  );
}
