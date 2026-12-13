import { and, asc, eq, gt, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { TakeoutWatch } from "@/lib/takeout-history";
import type {
  TakeoutPlaylist,
  TakeoutPlaylistVideo,
} from "@/lib/takeout-lists";
import type { AppDb } from "@/server/db/client";
import {
  interactions,
  playlistItems,
  playlists,
  subscriptions,
  watchHistory,
} from "@/server/db/schema";

type AppTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

export type TakeoutImportMode = "merge" | "replace";

export type TakeoutImportInput = {
  /**
   * "merge" adds what isn't there yet; "replace" first clears the history,
   * the subscriptions, the Watch later list and the playlists of the same
   * name, for the parts being imported.
   */
  mode: TakeoutImportMode;
  history?: readonly TakeoutWatch[];
  subscriptions?: readonly string[];
  playlists?: readonly TakeoutPlaylist[];
  watchLater?: readonly TakeoutPlaylistVideo[];
};

export type TakeoutImportResult = {
  history: { added: number; updated: number };
  subscriptions: { added: number };
  playlists: { created: number; videosAdded: number };
  watchLater: { added: number };
};

/** Placeholder the history keeps when the export had no channel. */
const UNKNOWN_CHANNEL = "unknown";
const DEFAULT_IMPORTED_FULL_WATCH_SECONDS = 15 * 60;
/** Rows per INSERT, well under SQLite's bound-parameter limit. */
const INSERT_CHUNK_SIZE = 500;

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < rows.length; start += INSERT_CHUNK_SIZE) {
    out.push(rows.slice(start, start + INSERT_CHUNK_SIZE));
  }
  return out;
}

/**
 * Takeout doesn't say how long a video was watched: imported watches count
 * as full ones, as long as the user's average watch here (15 min by default).
 */
function importedFullWatchSeconds(db: AppTransaction, userId: number): number {
  const average = db
    .select({
      seconds: sql<number>`cast(avg(${watchHistory.durationWatched}) as integer)`,
    })
    .from(watchHistory)
    .where(
      and(
        eq(watchHistory.userId, userId),
        eq(watchHistory.isDeleted, 0),
        gt(watchHistory.durationWatched, 0),
      ),
    )
    .all()[0]?.seconds;
  if (!average || !Number.isFinite(average)) {
    return DEFAULT_IMPORTED_FULL_WATCH_SECONDS;
  }
  return Math.max(60, Math.min(3 * 3600, Math.floor(average)));
}

type StoredWatch = {
  id: number;
  startedAt: number;
  channelId: string;
  videoTitle: string | null;
  channelName: string | null;
};

function watchKey(videoId: string, startedAt: number): string {
  return `${videoId}:${startedAt}`;
}

/** Furthest a time zone sits from UTC. */
const MAX_ZONE_OFFSET_SEC = 14 * 3600;
/** Time zones differ from UTC by whole quarter hours. */
const ZONE_STEP_SEC = 15 * 60;
/**
 * Watches needed at the same gap before it counts as an earlier import's
 * offset: a rewatch falls on a whole quarter hour by chance once in 900.
 */
const MIN_OFFSET_MATCHES = 3;

/**
 * Gaps, most common first, between this export's times and the untitled rows
 * an earlier import left for the same videos. That import stored the time
 * shown in its own export as if it were UTC, and an export shows every time
 * in the zone in effect when it was made: a summer export is two hours off
 * all year in Paris, a winter one an hour off.
 */
function earlierImportOffsets(
  watches: readonly TakeoutWatch[],
  untitledByVideo: ReadonlyMap<string, readonly StoredWatch[]>,
): number[] {
  const counts = new Map<number, number>();
  for (const watch of watches) {
    for (const row of untitledByVideo.get(watch.videoId) ?? []) {
      const gap = row.startedAt - watch.watchedAt;
      if (gap === 0 || Math.abs(gap) > MAX_ZONE_OFFSET_SEC) continue;
      if (gap % ZONE_STEP_SEC !== 0) continue;
      counts.set(gap, (counts.get(gap) ?? 0) + 1);
    }
  }
  return [...counts]
    .filter(([, matches]) => matches >= MIN_OFFSET_MATCHES)
    .sort((left, right) => right[1] - left[1])
    .map(([gap]) => gap);
}

/**
 * Adds the watches not stored yet. A watch already there gets the title,
 * channel and corrected time the export now provides: same video at the same
 * second, or at the second an earlier import stored it (this export's local
 * time, or a gap shared by many watches). An earlier import's copy of a
 * watch that is also stored at the right time is removed.
 */
function importHistory(
  tx: AppTransaction,
  userId: number,
  watches: readonly TakeoutWatch[],
  replace: boolean,
): TakeoutImportResult["history"] {
  const fullWatchSeconds = importedFullWatchSeconds(tx, userId);
  if (replace) {
    tx.delete(watchHistory).where(eq(watchHistory.userId, userId)).run();
  }

  const stored = new Map<string, StoredWatch | "new">();
  const rows = tx
    .select({
      id: watchHistory.id,
      videoId: watchHistory.videoId,
      startedAt: watchHistory.startedAt,
      channelId: watchHistory.channelId,
      videoTitle: watchHistory.videoTitle,
      channelName: watchHistory.channelName,
    })
    .from(watchHistory)
    .where(eq(watchHistory.userId, userId))
    .all();
  const untitledByVideo = new Map<string, StoredWatch[]>();
  for (const { videoId, ...row } of rows) {
    stored.set(watchKey(videoId, row.startedAt), row);
    if (row.videoTitle) continue;
    const untitled = untitledByVideo.get(videoId) ?? [];
    untitled.push(row);
    untitledByVideo.set(videoId, untitled);
  }
  const offsets = earlierImportOffsets(watches, untitledByVideo);

  const inserts: (typeof watchHistory.$inferInsert)[] = [];
  let updated = 0;
  for (const watch of watches) {
    const key = watchKey(watch.videoId, watch.watchedAt);
    const legacyKey =
      watch.legacyWatchedAt === undefined
        ? null
        : watchKey(watch.videoId, watch.legacyWatchedAt);
    const offsetKeys = offsets.map((offset) =>
      watchKey(watch.videoId, watch.watchedAt + offset),
    );
    const earlierCopies = offsetKeys.flatMap((offsetKey) => {
      const row = stored.get(offsetKey);
      return row && row !== "new" && !row.videoTitle
        ? [{ key: offsetKey, row }]
        : [];
    });
    const existing =
      stored.get(key) ??
      (legacyKey ? stored.get(legacyKey) : undefined) ??
      earlierCopies[0]?.row;

    if (existing === "new") continue;
    if (!existing) {
      inserts.push({
        userId,
        videoId: watch.videoId,
        channelId: watch.channelId ?? UNKNOWN_CHANNEL,
        startedAt: watch.watchedAt,
        durationWatched: fullWatchSeconds,
        completed: 1,
        isDeleted: 0,
        videoTitle: watch.videoTitle,
        channelName: watch.channelName,
        createdAt: watch.watchedAt,
      });
      stored.set(key, "new");
      continue;
    }

    const patch: Partial<typeof watchHistory.$inferInsert> = {};
    if (existing.startedAt !== watch.watchedAt) {
      patch.startedAt = watch.watchedAt;
    }
    if (!existing.videoTitle && watch.videoTitle) {
      patch.videoTitle = watch.videoTitle;
    }
    if (!existing.channelName && watch.channelName) {
      patch.channelName = watch.channelName;
    }
    if (existing.channelId === UNKNOWN_CHANNEL && watch.channelId) {
      patch.channelId = watch.channelId;
    }
    const duplicates = earlierCopies.filter(
      ({ row }) => row.id !== existing.id,
    );
    if (duplicates.length > 0) {
      tx.delete(watchHistory)
        .where(
          inArray(
            watchHistory.id,
            duplicates.map(({ row }) => row.id),
          ),
        )
        .run();
      for (const duplicate of duplicates) stored.delete(duplicate.key);
    }
    if (Object.keys(patch).length > 0) {
      tx.update(watchHistory)
        .set(patch)
        .where(eq(watchHistory.id, existing.id))
        .run();
    }
    if (Object.keys(patch).length > 0 || duplicates.length > 0) updated += 1;
    for (const { key: earlierKey, row } of earlierCopies) {
      if (row.id === existing.id) stored.delete(earlierKey);
    }
    if (legacyKey) stored.delete(legacyKey);
    stored.set(key, "new");
  }

  for (const chunk of chunks(inserts)) {
    tx.insert(watchHistory).values(chunk).run();
  }
  return { added: inserts.length, updated };
}

function importSubscriptions(
  tx: AppTransaction,
  userId: number,
  channelIds: readonly string[],
  replace: boolean,
): TakeoutImportResult["subscriptions"] {
  if (replace) {
    tx.delete(subscriptions).where(eq(subscriptions.userId, userId)).run();
  }
  const subscribedAt = Math.floor(Date.now() / 1000);
  let added = 0;
  for (const chunk of chunks(channelIds)) {
    const result = tx
      .insert(subscriptions)
      .values(chunk.map((channelId) => ({ userId, channelId, subscribedAt })))
      .onConflictDoNothing({
        target: [subscriptions.userId, subscriptions.channelId],
      })
      .run();
    added += result.changes;
  }
  return { added };
}

/** Each playlist joins the one of the same name, or is created. */
function importPlaylists(
  tx: AppTransaction,
  userId: number,
  imported: readonly TakeoutPlaylist[],
  replace: boolean,
): TakeoutImportResult["playlists"] {
  const now = Math.floor(Date.now() / 1000);
  const idsByName = new Map(
    tx
      .select({ id: playlists.id, name: playlists.name })
      .from(playlists)
      .where(eq(playlists.userId, userId))
      .all()
      .map((playlist) => [playlist.name, playlist.id]),
  );
  let created = 0;
  let videosAdded = 0;
  for (const playlist of imported) {
    const name = playlist.name.trim();
    let playlistId = idsByName.get(name);
    if (playlistId === undefined) {
      const firstAddedAt = Math.min(
        ...playlist.videos.map((video) => video.addedAt),
      );
      playlistId = tx
        .insert(playlists)
        .values({ userId, name, createdAt: firstAddedAt, updatedAt: now })
        .returning({ id: playlists.id })
        .get().id;
      idsByName.set(name, playlistId);
      created += 1;
    } else if (replace) {
      tx.delete(playlistItems)
        .where(eq(playlistItems.playlistId, playlistId))
        .run();
    }
    for (const chunk of chunks(playlist.videos)) {
      const result = tx
        .insert(playlistItems)
        .values(
          chunk.map((video) => ({
            playlistId,
            videoId: video.videoId,
            addedAt: video.addedAt,
          })),
        )
        .onConflictDoNothing({
          target: [playlistItems.playlistId, playlistItems.videoId],
        })
        .run();
      videosAdded += result.changes;
    }
    tx.update(playlists)
      .set({ updatedAt: now })
      .where(eq(playlists.id, playlistId))
      .run();
  }
  return { created, videosAdded };
}

/** YouTube's Watch later list becomes owntube's (saved videos). */
function importWatchLater(
  tx: AppTransaction,
  userId: number,
  videos: readonly TakeoutPlaylistVideo[],
  replace: boolean,
): TakeoutImportResult["watchLater"] {
  const isSaved = and(
    eq(interactions.userId, userId),
    eq(interactions.type, "save"),
  );
  if (replace) tx.delete(interactions).where(isSaved).run();
  const saved = new Set(
    tx
      .select({ videoId: interactions.videoId })
      .from(interactions)
      .where(isSaved)
      .all()
      .map((row) => row.videoId),
  );
  const rows = videos
    .filter((video) => !saved.has(video.videoId))
    .map((video) => ({
      userId,
      videoId: video.videoId,
      type: "save",
      createdAt: video.addedAt,
    }));
  for (const chunk of chunks(rows)) {
    tx.insert(interactions).values(chunk).run();
  }
  return { added: rows.length };
}

type UntitledRow = {
  id: number;
  videoId: string;
  channelId: string | null;
  channelName: string | null;
};

type HistoryMeta = {
  videoTitle: string;
  channelName: string | null;
  channelId: string | null;
};

/**
 * The latest title the user's history stored for each of these videos, read
 * in one pass: a lookup per video would scan the history each time.
 */
function historyTitles(
  tx: AppTransaction,
  userId: number,
  videoIds: ReadonlySet<string>,
): Map<string, HistoryMeta> {
  const titles = new Map<string, HistoryMeta>();
  const rows = tx
    .select({
      videoId: watchHistory.videoId,
      videoTitle: watchHistory.videoTitle,
      channelName: watchHistory.channelName,
      channelId: watchHistory.channelId,
    })
    .from(watchHistory)
    .where(
      and(eq(watchHistory.userId, userId), isNotNull(watchHistory.videoTitle)),
    )
    .orderBy(asc(watchHistory.startedAt))
    .all();
  for (const row of rows) {
    if (!row.videoTitle || !videoIds.has(row.videoId)) continue;
    titles.set(row.videoId, {
      videoTitle: row.videoTitle,
      channelName: row.channelName,
      channelId: row.channelId === UNKNOWN_CHANNEL ? null : row.channelId,
    });
  }
  return titles;
}

function titledPatch(row: UntitledRow, meta: HistoryMeta) {
  return {
    videoTitle: meta.videoTitle,
    channelName: row.channelName ?? meta.channelName,
    channelId: row.channelId ?? meta.channelId,
  };
}

/**
 * Playlist rows and saved or liked videos without a title take the one the
 * history stored for the same video.
 */
function fillTitlesFromHistory(tx: AppTransaction, userId: number): void {
  const untitledItems: UntitledRow[] = tx
    .select({
      id: playlistItems.id,
      videoId: playlistItems.videoId,
      channelId: playlistItems.channelId,
      channelName: playlistItems.channelName,
    })
    .from(playlistItems)
    .innerJoin(playlists, eq(playlists.id, playlistItems.playlistId))
    .where(and(eq(playlists.userId, userId), isNull(playlistItems.videoTitle)))
    .all();
  const untitledInteractions: UntitledRow[] = tx
    .select({
      id: interactions.id,
      videoId: interactions.videoId,
      channelId: interactions.channelId,
      channelName: interactions.channelName,
    })
    .from(interactions)
    .where(
      and(eq(interactions.userId, userId), isNull(interactions.videoTitle)),
    )
    .all();
  if (untitledItems.length === 0 && untitledInteractions.length === 0) return;

  const titles = historyTitles(
    tx,
    userId,
    new Set(
      [...untitledItems, ...untitledInteractions].map((row) => row.videoId),
    ),
  );
  for (const item of untitledItems) {
    const meta = titles.get(item.videoId);
    if (!meta) continue;
    tx.update(playlistItems)
      .set(titledPatch(item, meta))
      .where(eq(playlistItems.id, item.id))
      .run();
  }
  for (const interaction of untitledInteractions) {
    const meta = titles.get(interaction.videoId);
    if (!meta) continue;
    tx.update(interactions)
      .set(titledPatch(interaction, meta))
      .where(eq(interactions.id, interaction.id))
      .run();
  }
}

/** Writes the parts of a Takeout export the viewer chose, in one transaction. */
export function importTakeout(
  db: AppDb,
  userId: number,
  input: TakeoutImportInput,
): TakeoutImportResult {
  const replace = input.mode === "replace";
  return db.transaction((tx) => {
    const result: TakeoutImportResult = {
      history: input.history
        ? importHistory(tx, userId, input.history, replace)
        : { added: 0, updated: 0 },
      subscriptions: input.subscriptions
        ? importSubscriptions(tx, userId, input.subscriptions, replace)
        : { added: 0 },
      playlists: input.playlists
        ? importPlaylists(tx, userId, input.playlists, replace)
        : { created: 0, videosAdded: 0 },
      watchLater: input.watchLater
        ? importWatchLater(tx, userId, input.watchLater, replace)
        : { added: 0 },
    };
    fillTitlesFromHistory(tx, userId);
    return result;
  });
}
