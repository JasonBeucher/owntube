import { and, gt, inArray } from "drizzle-orm";
import { logger } from "@/lib/logger";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { AppDb } from "@/server/db/client";
import { videoCache } from "@/server/db/schema";
import { upstreamGetText } from "@/server/services/upstream-get";
import { fetchChannelRss } from "@/server/subscriptions/channel-rss";

const ORIGINAL_TITLE_KEY_PREFIX = "original_title:v1:";
const ORIGINAL_TITLE_TTL_SEC = 7 * 24 * 60 * 60;
const MEMORY_CACHE_MAX_ENTRIES = 10_000;
const NEGATIVE_CACHE_TTL_MS = 15 * 60 * 1000;
const NEGATIVE_CACHE_MAX_ENTRIES = 5_000;
const SQLITE_CHUNK_SIZE = 200;
const OEMBED_CONCURRENCY = 10;
const OEMBED_TIMEOUT_MS = 2_500;
const BATCH_BUDGET_MS = 4_000;
const OEMBED_RATE_LIMIT_COOLDOWN_MS = 5 * 60 * 1000;

type TitleCacheEntry = {
  title: string;
  expiresAtMs: number;
};

const memoryCache = new Map<string, TitleCacheEntry>();
const negativeCache = new Map<string, number>();
const inFlightOembed = new Map<string, Promise<string | null>>();
let oembedCooldownUntilMs = 0;

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

export function originalTitleCacheKey(videoId: string): string {
  return `${ORIGINAL_TITLE_KEY_PREFIX}${videoId}`;
}

export function buildYoutubeOembedUrl(videoId: string): string {
  const url = new URL("https://www.youtube.com/oembed");
  url.searchParams.set("url", `https://www.youtube.com/watch?v=${videoId}`);
  url.searchParams.set("format", "json");
  return url.toString();
}

function setMemoryTitle(
  videoId: string,
  title: string,
  expiresAtSec: number,
): void {
  const expiresAtMs = expiresAtSec * 1000;
  if (memoryCache.has(videoId)) {
    memoryCache.delete(videoId);
  } else if (memoryCache.size >= MEMORY_CACHE_MAX_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }
  memoryCache.set(videoId, { title, expiresAtMs });
  negativeCache.delete(videoId);
}

function getMemoryTitle(videoId: string, nowMs: number): string | null {
  const hit = memoryCache.get(videoId);
  if (!hit) return null;
  if (hit.expiresAtMs <= nowMs) {
    memoryCache.delete(videoId);
    return null;
  }
  return hit.title;
}

function markNegative(videoId: string, nowMs: number): void {
  if (negativeCache.size >= NEGATIVE_CACHE_MAX_ENTRIES) {
    const oldest = negativeCache.keys().next().value;
    if (oldest !== undefined) negativeCache.delete(oldest);
  }
  negativeCache.set(videoId, nowMs + NEGATIVE_CACHE_TTL_MS);
}

function isNegativelyCached(videoId: string, nowMs: number): boolean {
  const expiresAtMs = negativeCache.get(videoId);
  if (expiresAtMs === undefined) return false;
  if (expiresAtMs <= nowMs) {
    negativeCache.delete(videoId);
    return false;
  }
  return true;
}

function parseCachedTitlePayload(payloadJson: string): string | null {
  try {
    const parsed = JSON.parse(payloadJson) as { title?: unknown };
    if (typeof parsed.title === "string") {
      const trimmed = parsed.title.trim();
      if (trimmed.length > 0) return trimmed;
    }
  } catch {
    // Corrupted cache row; ignore and refetch.
  }
  return null;
}

function readDbOriginalTitles(
  db: AppDb,
  videoIds: readonly string[],
): Map<string, string> {
  const out = new Map<string, string>();
  if (videoIds.length === 0) return out;
  const now = nowUnix();
  const keyToId = new Map<string, string>();
  const keys: string[] = [];
  for (const videoId of videoIds) {
    const key = originalTitleCacheKey(videoId);
    keyToId.set(key, videoId);
    keys.push(key);
  }
  try {
    for (let start = 0; start < keys.length; start += SQLITE_CHUNK_SIZE) {
      const chunk = keys.slice(start, start + SQLITE_CHUNK_SIZE);
      const rows = db
        .select({
          cacheKey: videoCache.cacheKey,
          payloadJson: videoCache.payloadJson,
          expiresAt: videoCache.expiresAt,
        })
        .from(videoCache)
        .where(
          and(
            inArray(videoCache.cacheKey, chunk),
            gt(videoCache.expiresAt, now),
          ),
        )
        .all();
      for (const row of rows) {
        const videoId = keyToId.get(row.cacheKey);
        if (!videoId) continue;
        const title = parseCachedTitlePayload(row.payloadJson);
        if (!title) continue;
        out.set(videoId, title);
        setMemoryTitle(videoId, title, row.expiresAt);
      }
    }
  } catch (error) {
    logger.warn("original_titles.db_read_failed", {
      message: error instanceof Error ? error.message : String(error),
    });
  }
  return out;
}

/**
 * Persists canonical original-language titles (from YouTube RSS or oEmbed)
 * into memory and SQLite so subsequent channel/feed/search requests reuse them.
 */
export function rememberOriginalTitles(
  db: AppDb,
  entries: readonly { videoId: string; title: string }[],
): void {
  const cleaned = new Map<string, string>();
  for (const entry of entries) {
    const videoId = entry.videoId.trim();
    const title = entry.title.trim();
    if (!videoId || !title) continue;
    cleaned.set(videoId, title);
  }
  if (cleaned.size === 0) return;

  const now = nowUnix();
  const expiresAt = now + ORIGINAL_TITLE_TTL_SEC;
  const rows: {
    cacheKey: string;
    source: string;
    kind: string;
    payloadJson: string;
    fetchedAt: number;
    expiresAt: number;
  }[] = [];

  for (const [videoId, title] of cleaned) {
    setMemoryTitle(videoId, title, expiresAt);
    rows.push({
      cacheKey: originalTitleCacheKey(videoId),
      source: "youtube",
      kind: "original_title",
      payloadJson: JSON.stringify({ title }),
      fetchedAt: now,
      expiresAt,
    });
  }

  try {
    db.transaction((tx) => {
      for (let start = 0; start < rows.length; start += SQLITE_CHUNK_SIZE) {
        const chunk = rows.slice(start, start + SQLITE_CHUNK_SIZE);
        for (const row of chunk) {
          tx.insert(videoCache)
            .values(row)
            .onConflictDoUpdate({
              target: videoCache.cacheKey,
              set: {
                payloadJson: row.payloadJson,
                source: row.source,
                kind: row.kind,
                fetchedAt: row.fetchedAt,
                expiresAt: row.expiresAt,
              },
            })
            .run();
        }
      }
    });
  } catch (error) {
    logger.warn("original_titles.db_write_failed", {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

async function fetchOembedOriginalTitle(
  videoId: string,
  timeoutMs = OEMBED_TIMEOUT_MS,
): Promise<string | null> {
  const nowMs = Date.now();
  if (nowMs < oembedCooldownUntilMs) return null;

  const existing = inFlightOembed.get(videoId);
  if (existing) return existing;

  const task = (async (): Promise<string | null> => {
    try {
      const { status, ok, text } = await upstreamGetText(
        buildYoutubeOembedUrl(videoId),
        timeoutMs,
      );
      if (status === 429) {
        oembedCooldownUntilMs = Date.now() + OEMBED_RATE_LIMIT_COOLDOWN_MS;
        logger.warn("original_titles.oembed_rate_limited", { videoId });
        return null;
      }
      if (!ok) {
        if (
          status === 400 ||
          status === 401 ||
          status === 403 ||
          status === 404
        ) {
          markNegative(videoId, Date.now());
        }
        return null;
      }
      const parsed = JSON.parse(text) as { title?: unknown };
      if (typeof parsed.title !== "string") return null;
      const trimmed = parsed.title.trim();
      return trimmed.length > 0 ? trimmed : null;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlightOembed.delete(videoId);
  });

  inFlightOembed.set(videoId, task);
  return task;
}

export type ApplyOriginalTitlesOptions = {
  /**
   * When set, fetches the channel's YouTube RSS feed first (1 request covers
   * the latest 15 uploads with original titles) before falling back to oEmbed
   * for any remaining videos.
   */
  channelId?: string;
  /** Pre-fetched original titles (e.g. from RSS) to apply and cache. */
  knownTitles?: ReadonlyMap<string, string>;
};

/**
 * Replaces upstream (potentially auto-translated) titles with each video's
 * original-language title from YouTube RSS / oEmbed, backed by a 7-day SQLite
 * and in-memory cache. Always falls back to the upstream title on error.
 */
export async function applyOriginalTitles<
  T extends { videoId: string; title: string },
>(
  db: AppDb,
  videos: readonly T[],
  options?: ApplyOriginalTitlesOptions,
): Promise<T[]> {
  if (videos.length === 0) return [...videos];

  const nowMs = Date.now();
  const uniqueIds = [
    ...new Set(videos.map((v) => v.videoId.trim()).filter(Boolean)),
  ];
  const resolved = new Map<string, string>();
  const toPersist: { videoId: string; title: string }[] = [];

  if (options?.knownTitles) {
    for (const [videoId, title] of options.knownTitles) {
      const cleanId = videoId.trim();
      const cleanTitle = title.trim();
      if (!cleanId || !cleanTitle) continue;
      resolved.set(cleanId, cleanTitle);
      toPersist.push({ videoId: cleanId, title: cleanTitle });
    }
  }

  const missingForDb: string[] = [];
  for (const videoId of uniqueIds) {
    if (resolved.has(videoId)) continue;
    const mem = getMemoryTitle(videoId, nowMs);
    if (mem) {
      resolved.set(videoId, mem);
    } else {
      missingForDb.push(videoId);
    }
  }

  if (missingForDb.length > 0) {
    const dbHits = readDbOriginalTitles(db, missingForDb);
    for (const [videoId, title] of dbHits) {
      resolved.set(videoId, title);
    }
  }

  let unresolved = uniqueIds.filter(
    (videoId) => !resolved.has(videoId) && !isNegativelyCached(videoId, nowMs),
  );

  if (unresolved.length > 0 && options?.channelId) {
    const rssEntries = await fetchChannelRss(options.channelId);
    if (rssEntries.length > 0) {
      for (const entry of rssEntries) {
        const cleanId = entry.video.videoId.trim();
        const cleanTitle = entry.video.title.trim();
        if (!cleanId || !cleanTitle) continue;
        toPersist.push({ videoId: cleanId, title: cleanTitle });
        if (!resolved.has(cleanId)) {
          resolved.set(cleanId, cleanTitle);
        }
      }
      unresolved = unresolved.filter((videoId) => !resolved.has(videoId));
    }
  }

  if (unresolved.length > 0 && Date.now() >= oembedCooldownUntilMs) {
    const deadline = Date.now() + BATCH_BUDGET_MS;
    const fetched = await mapWithConcurrency(
      unresolved,
      OEMBED_CONCURRENCY,
      async (videoId) => {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return null;
        const timeout = Math.min(OEMBED_TIMEOUT_MS, Math.max(500, remaining));
        return fetchOembedOriginalTitle(videoId, timeout);
      },
    );
    for (let i = 0; i < unresolved.length; i++) {
      const title = fetched[i];
      const videoId = unresolved[i];
      if (title && videoId) {
        resolved.set(videoId, title);
        toPersist.push({ videoId, title });
      }
    }
  }

  if (toPersist.length > 0) {
    rememberOriginalTitles(db, toPersist);
  }

  let changed = false;
  const out = videos.map((video) => {
    const original = resolved.get(video.videoId);
    if (!original || original === video.title) return video;
    changed = true;
    return { ...video, title: original };
  });

  return changed ? out : [...videos];
}

/** Resolves the original-language title of a single video, falling back to `fallbackTitle`. */
export async function resolveOriginalTitle(
  db: AppDb,
  videoId: string,
  fallbackTitle: string,
): Promise<string> {
  const [result] = await applyOriginalTitles(db, [
    { videoId, title: fallbackTitle },
  ]);
  return result?.title ?? fallbackTitle;
}

/** Test hook: clears in-memory positive/negative caches and cooldown state. */
export function resetOriginalTitleCacheForTests(): void {
  memoryCache.clear();
  negativeCache.clear();
  inFlightOembed.clear();
  oembedCooldownUntilMs = 0;
}
