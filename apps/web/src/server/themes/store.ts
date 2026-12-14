import { and, count, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { AppDb } from "@/server/db/client";
import {
  channelMeta,
  channelThemes,
  interactions,
  subscriptions,
  themes,
  videoThemes,
  watchHistory,
} from "@/server/db/schema";
import {
  decayedWatchWeight,
  WATCH_BUCKET_SECONDS,
} from "@/server/themes/ranking";
import type { ProposedTheme } from "@/server/themes/responses";

export type ThemeRow = typeof themes.$inferSelect;
export type ChannelThemeRow = typeof channelThemes.$inferSelect;

export function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

export function parseThemeExamples(examplesJson: string): string[] {
  try {
    const parsed = JSON.parse(examplesJson) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

export function listUserThemes(db: AppDb, userId: number): ThemeRow[] {
  return db
    .select()
    .from(themes)
    .where(eq(themes.userId, userId))
    .orderBy(themes.id)
    .all();
}

export function readUserTheme(
  db: AppDb,
  userId: number,
  themeId: number,
): ThemeRow | undefined {
  return db
    .select()
    .from(themes)
    .where(and(eq(themes.userId, userId), eq(themes.id, themeId)))
    .get();
}

export function readChannelThemes(
  db: AppDb,
  userId: number,
): ChannelThemeRow[] {
  return db
    .select()
    .from(channelThemes)
    .where(eq(channelThemes.userId, userId))
    .all();
}

export type SubscribedChannel = {
  channelId: string;
  name: string | null;
  avatarUrl: string | null;
  /** All-time watches, deleted history entries excluded. */
  views: number;
};

/** The user's subscriptions with their known name and watch count. */
export function listSubscribedChannels(
  db: AppDb,
  userId: number,
): SubscribedChannel[] {
  const rows = db
    .select({
      channelId: subscriptions.channelId,
      name: channelMeta.channelName,
      avatarUrl: channelMeta.avatarUrl,
    })
    .from(subscriptions)
    .leftJoin(channelMeta, eq(channelMeta.channelId, subscriptions.channelId))
    .where(eq(subscriptions.userId, userId))
    .orderBy(sql`${subscriptions.subscribedAt} desc`)
    .all();
  const views = new Map(
    db
      .select({ channelId: watchHistory.channelId, views: count() })
      .from(watchHistory)
      .where(
        and(eq(watchHistory.userId, userId), eq(watchHistory.isDeleted, 0)),
      )
      .groupBy(watchHistory.channelId)
      .all()
      .map((row) => [row.channelId, row.views]),
  );
  return rows.map((row) => ({
    channelId: row.channelId,
    name: row.name,
    avatarUrl: row.avatarUrl,
    views: views.get(row.channelId) ?? 0,
  }));
}

/** Every channel in the user's history, however briefly watched. */
export function watchedChannelIds(db: AppDb, userId: number): Set<string> {
  return new Set(
    db
      .selectDistinct({ channelId: watchHistory.channelId })
      .from(watchHistory)
      .where(
        and(eq(watchHistory.userId, userId), eq(watchHistory.isDeleted, 0)),
      )
      .all()
      .map((row) => row.channelId),
  );
}

/**
 * A watch counts once it lasted this long. Google's history logs every Short
 * swiped and every video that played a few seconds in a feed as watched: the
 * next watch starting under two minutes later gives them away.
 */
export const MIN_REAL_WATCH_SECONDS = 120;

/**
 * Decayed weight of every channel the user really watched: Shorts and watches
 * cut short (by their own length, or by the next watch) don't count.
 */
export function channelWatchWeights(
  db: AppDb,
  userId: number,
  nowSec: number,
): Map<string, number> {
  const rows = db.all<{ channelId: string; bucket: number; count: number }>(sql`
    with timed as (
      select
        ${watchHistory.channelId} as channel_id,
        ${watchHistory.startedAt} as started_at,
        ${watchHistory.isShort} as is_short,
        ${watchHistory.durationWatched} as duration_watched,
        lead(${watchHistory.startedAt}) over (order by ${watchHistory.startedAt})
          - ${watchHistory.startedAt} as until_next
      from ${watchHistory}
      where ${watchHistory.userId} = ${userId} and ${watchHistory.isDeleted} = 0
    )
    select
      channel_id as channelId,
      started_at / ${WATCH_BUCKET_SECONDS} as bucket,
      count(*) as count
    from timed
    where is_short = 0
      and min(duration_watched, coalesce(until_next, duration_watched))
        >= ${MIN_REAL_WATCH_SECONDS}
    group by channel_id, bucket
  `);
  const buckets = new Map<string, { bucket: number; count: number }[]>();
  for (const row of rows) {
    const list = buckets.get(row.channelId) ?? [];
    list.push({ bucket: Number(row.bucket), count: row.count });
    buckets.set(row.channelId, list);
  }
  const weights = new Map<string, number>();
  for (const [channelId, list] of buckets) {
    weights.set(channelId, decayedWatchWeight(list, nowSec));
  }
  return weights;
}

export function insertThemes(
  db: AppDb,
  userId: number,
  proposals: readonly ProposedTheme[],
  source: "ai" | "user",
): ThemeRow[] {
  if (proposals.length === 0) return [];
  const now = nowUnix();
  return db
    .insert(themes)
    .values(
      proposals.map((proposal) => ({
        userId,
        slug: proposal.slug,
        name: proposal.name,
        description: proposal.description,
        examplesJson: JSON.stringify(proposal.examples),
        source,
        createdAt: now,
        updatedAt: now,
      })),
    )
    .returning()
    .all();
}

export type ClassificationValues = {
  themeId: number | null;
  secondaryThemeId: number | null;
  confidence: number | null;
  context: "cache" | "upstream" | "name";
};

/**
 * Stores an LLM classification. A channel the user placed by hand keeps its
 * theme: returns false and writes nothing.
 */
export function saveAiClassification(
  db: AppDb,
  userId: number,
  channelId: string,
  values: ClassificationValues,
): boolean {
  const existing = db
    .select({ id: channelThemes.id, source: channelThemes.source })
    .from(channelThemes)
    .where(
      and(
        eq(channelThemes.userId, userId),
        eq(channelThemes.channelId, channelId),
      ),
    )
    .get();
  if (existing?.source === "user") return false;
  const row = { ...values, source: "ai" as const, classifiedAt: nowUnix() };
  if (existing) {
    db.update(channelThemes)
      .set(row)
      .where(eq(channelThemes.id, existing.id))
      .run();
  } else {
    db.insert(channelThemes)
      .values({ userId, channelId, ...row })
      .run();
  }
  return true;
}

/** Stores the user's own choice for a channel; the LLM never overwrites it. */
export function saveUserClassification(
  db: AppDb,
  userId: number,
  channelId: string,
  themeId: number | null,
  secondaryThemeId: number | null,
): void {
  const row = {
    themeId,
    secondaryThemeId: themeId !== null ? secondaryThemeId : null,
    source: "user" as const,
    classifiedAt: nowUnix(),
  };
  db.insert(channelThemes)
    .values({ userId, channelId, confidence: null, context: "name", ...row })
    .onConflictDoUpdate({
      target: [channelThemes.userId, channelThemes.channelId],
      set: row,
    })
    .run();
}

/**
 * Before a rebuild: drops the LLM classifications and the LLM themes the user
 * never touched and no hand-placed channel uses.
 */
export function clearAiThemes(
  db: AppDb,
  userId: number,
): { themesDeleted: number; classificationsDeleted: number } {
  return db.transaction((tx) => {
    const classifications = tx
      .delete(channelThemes)
      .where(
        and(eq(channelThemes.userId, userId), eq(channelThemes.source, "ai")),
      )
      .run();
    const usedIds = tx
      .select({
        themeId: channelThemes.themeId,
        secondaryThemeId: channelThemes.secondaryThemeId,
      })
      .from(channelThemes)
      .where(eq(channelThemes.userId, userId))
      .all()
      .flatMap((row) => [row.themeId, row.secondaryThemeId])
      .filter((id): id is number => id !== null);
    const conditions = [eq(themes.userId, userId), eq(themes.source, "ai")];
    if (usedIds.length > 0) conditions.push(notInArray(themes.id, usedIds));
    const deletedIds = tx
      .select({ id: themes.id })
      .from(themes)
      .where(and(...conditions))
      .all()
      .map((row) => row.id);
    requeueThemeVideos(tx, userId, deletedIds);
    const deleted =
      deletedIds.length > 0
        ? tx
            .delete(themes)
            .where(
              and(eq(themes.userId, userId), inArray(themes.id, deletedIds)),
            )
            .run()
        : { changes: 0 };
    return {
      themesDeleted: Number(deleted.changes ?? 0),
      classificationsDeleted: Number(classifications.changes ?? 0),
    };
  });
}

/** Marks themes as the user's, so that a rebuild keeps them. */
export function touchThemes(
  db: AppDb,
  userId: number,
  themeIds: readonly number[],
  values: Partial<
    Pick<ThemeRow, "name" | "description" | "hiddenOnHome" | "position">
  > = {},
): void {
  if (themeIds.length === 0) return;
  db.update(themes)
    .set({ ...values, source: "user", updatedAt: nowUnix() })
    .where(and(eq(themes.userId, userId), inArray(themes.id, [...themeIds])))
    .run();
}

/** Channels of a theme, as primary or secondary theme. */
export function channelIdsOfTheme(
  rows: readonly ChannelThemeRow[],
  themeId: number,
): string[] {
  return rows
    .filter(
      (row) => row.themeId === themeId || row.secondaryThemeId === themeId,
    )
    .map((row) => row.channelId);
}

export function deleteTheme(db: AppDb, userId: number, themeId: number): void {
  db.transaction((tx) => {
    requeueThemeVideos(tx, userId, [themeId]);
    tx.delete(themes)
      .where(and(eq(themes.userId, userId), eq(themes.id, themeId)))
      .run();
  });
}

type AppTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

/**
 * Videos sorted into themes about to be deleted go back to the LLM's queue,
 * first in line; meanwhile they follow their channel. Left as they were,
 * they would count as "Other" and leave every row.
 */
function requeueThemeVideos(
  tx: AppTransaction,
  userId: number,
  themeIds: readonly number[],
): void {
  if (themeIds.length === 0) return;
  tx.update(videoThemes)
    .set({ themeId: null, classifiedAt: null, themesVersion: null })
    .where(
      and(
        eq(videoThemes.userId, userId),
        inArray(videoThemes.themeId, [...themeIds]),
      ),
    )
    .run();
}

/** Moves every channel of `fromId` into `intoId`, then deletes `fromId`. */
export function mergeThemes(
  db: AppDb,
  userId: number,
  fromId: number,
  intoId: number,
): void {
  db.transaction((tx) => {
    const now = nowUnix();
    tx.update(channelThemes)
      .set({ themeId: intoId, classifiedAt: now })
      .where(
        and(
          eq(channelThemes.userId, userId),
          eq(channelThemes.themeId, fromId),
        ),
      )
      .run();
    tx.update(channelThemes)
      .set({ secondaryThemeId: intoId })
      .where(
        and(
          eq(channelThemes.userId, userId),
          eq(channelThemes.secondaryThemeId, fromId),
        ),
      )
      .run();
    tx.update(channelThemes)
      .set({ secondaryThemeId: null })
      .where(
        and(
          eq(channelThemes.userId, userId),
          eq(channelThemes.themeId, intoId),
          eq(channelThemes.secondaryThemeId, intoId),
        ),
      )
      .run();
    tx.update(videoThemes)
      .set({ themeId: intoId })
      .where(
        and(eq(videoThemes.userId, userId), eq(videoThemes.themeId, fromId)),
      )
      .run();
    tx.update(themes)
      .set({ source: "user", updatedAt: now })
      .where(and(eq(themes.userId, userId), eq(themes.id, intoId)))
      .run();
    tx.delete(themes)
      .where(and(eq(themes.userId, userId), eq(themes.id, fromId)))
      .run();
  });
}

/** Videos the user marked "Less like this" among `videoIds`. */
export function dislikedVideoIds(
  db: AppDb,
  userId: number,
  videoIds: readonly string[],
): Set<string> {
  if (videoIds.length === 0) return new Set();
  return new Set(
    db
      .select({ videoId: interactions.videoId })
      .from(interactions)
      .where(
        and(
          eq(interactions.userId, userId),
          eq(interactions.type, "dislike"),
          inArray(interactions.videoId, [...videoIds]),
        ),
      )
      .all()
      .map((row) => row.videoId),
  );
}

/** Saves a manual order: each theme gets its index as position. */
export function saveThemeOrder(
  db: AppDb,
  userId: number,
  orderedIds: readonly number[],
): void {
  db.transaction((tx) => {
    const now = nowUnix();
    orderedIds.forEach((themeId, position) => {
      tx.update(themes)
        .set({ position, updatedAt: now })
        .where(and(eq(themes.userId, userId), eq(themes.id, themeId)))
        .run();
    });
  });
}

/** Subscriptions with no classification yet. */
export function countUnclassifiedChannels(db: AppDb, userId: number): number {
  const classified = new Set(
    readChannelThemes(db, userId).map((row) => row.channelId),
  );
  return db
    .select({ channelId: subscriptions.channelId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .all()
    .filter((row) => !classified.has(row.channelId)).length;
}
