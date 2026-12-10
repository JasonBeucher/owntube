import { and, desc, eq, inArray } from "drizzle-orm";
import type { AppDb } from "@/server/db/client";
import { watchHistory } from "@/server/db/schema";
import type { ResumeEntry } from "@/server/playback/plan.types";

/**
 * Resume point per video for one user. A video can have several watches; the
 * most recent one is where the viewer left off.
 */
export function latestResumeEntries(
  db: AppDb,
  userId: number,
  videoIds: readonly string[],
): Map<string, ResumeEntry> {
  const latest = new Map<string, ResumeEntry>();
  if (videoIds.length === 0) return latest;
  const rows = db
    .select({
      videoId: watchHistory.videoId,
      positionSeconds: watchHistory.positionSeconds,
      videoDurationSeconds: watchHistory.videoDurationSeconds,
      completed: watchHistory.completed,
    })
    .from(watchHistory)
    .where(
      and(
        eq(watchHistory.userId, userId),
        eq(watchHistory.isDeleted, 0),
        inArray(watchHistory.videoId, [...videoIds]),
      ),
    )
    .orderBy(desc(watchHistory.startedAt))
    .all();
  for (const row of rows) {
    if (latest.has(row.videoId)) continue;
    latest.set(row.videoId, {
      positionSeconds: row.positionSeconds,
      videoDurationSeconds: row.videoDurationSeconds,
      completed: row.completed === 1,
    });
  }
  return latest;
}
