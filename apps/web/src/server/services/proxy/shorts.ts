import { invidiousPortCollidesWithNextApp } from "@/lib/invidious-port-collision";
import { logger } from "@/lib/logger";
import {
  filterShortsFeedVideos,
  invidiousItemIsDiscoveryShort,
  isDiscoveryShortVideo,
  pipedItemIsDiscoveryShort,
} from "@/lib/short-video";
import {
  SHORTS_DISCOVERY_FALLBACK_QUERIES,
  shortsSearchQueriesForRegion,
} from "@/lib/shorts-discovery-queries";
import type { AppDb } from "@/server/db/client";
import {
  readFreshCacheRow,
  readLatestCacheRow,
  shortsFeedCacheKey,
  writeCache,
} from "@/server/services/proxy/cache";
import {
  type ProxySourceOverrides,
  resolveProxyBaseCandidates,
} from "@/server/services/proxy/config";
import {
  recordUpstreamFailure,
  throwIfUpstreamFailed,
} from "@/server/services/proxy/errors";
import { fetchJson } from "@/server/services/proxy/http";
import { mapInvidiousItem } from "@/server/services/proxy/mappers/invidious";
import {
  mapPipedItem,
  pipedNextPage,
  pipedRootItems,
} from "@/server/services/proxy/mappers/piped";
import {
  liveUpstreamSource,
  normalizeBaseUrl,
} from "@/server/services/proxy/normalize";
import { buildPipedSearchUrl } from "@/server/services/proxy/search";
import { buildPipedTrendingUrl } from "@/server/services/proxy/trending";
import {
  cachedShortsFeedPayloadSchema,
  type ShortsFeedInput,
  type ShortsFeedResult,
  shortsFeedResultSchema,
  type UnifiedVideo,
} from "@/server/services/proxy.types";
import { acquireUpstreamSlot } from "@/server/services/rate-limiter";

const inFlightShortsFeed = new Map<string, Promise<ShortsFeedResult>>();

export function clearShortsInFlight(): void {
  inFlightShortsFeed.clear();
}

function resolveShortsDiscoveryQueries(
  input: ShortsFeedInput,
  region: string,
): string[] {
  if (input.discoveryQueries && input.discoveryQueries.length > 0) {
    return [...input.discoveryQueries];
  }
  const regional = shortsSearchQueriesForRegion(region);
  return [
    ...regional,
    ...SHORTS_DISCOVERY_FALLBACK_QUERIES.filter((q) => !regional.includes(q)),
  ];
}

function readFreshShortsFeedCache(
  db: AppDb,
  key: string,
): ShortsFeedResult | null {
  const row = readFreshCacheRow(db, key);
  if (!row) return null;
  const raw = JSON.parse(row.payloadJson) as unknown;
  const parsed = cachedShortsFeedPayloadSchema.safeParse(raw);
  if (!parsed.success) return null;
  logger.info("video_cache.hit", { cacheKey: key, kind: row.kind });
  return {
    videos: parsed.data.videos,
    continuation: parsed.data.continuation,
    sourceUsed: "cache",
    stale: false,
  };
}

function readStaleShortsFeedCache(
  db: AppDb,
  key: string,
): ShortsFeedResult | null {
  const row = readLatestCacheRow(db, key);
  if (!row) return null;
  const raw = JSON.parse(row.payloadJson) as unknown;
  const parsed = cachedShortsFeedPayloadSchema.safeParse(raw);
  if (!parsed.success) return null;
  logger.warn("video_cache.stale_hit", { cacheKey: key, kind: row.kind });
  return {
    videos: parsed.data.videos,
    continuation: parsed.data.continuation,
    sourceUsed: "cache",
    stale: true,
    warning: "Upstream unavailable, serving stale cache.",
  };
}

/**
 * Hashtag pages Invidious reads shorts from, page by page. Its search returns
 * almost no shorts (YouTube lists them in shelves Invidious skips) and a
 * channel's Shorts tab fails to parse there, while these pages hold mostly
 * real shorts and answer in well under a second.
 */
const INVIDIOUS_SHORTS_HASHTAGS = ["viral", "shorts", "shortsfeed"] as const;

function buildInvidiousHashtagUrl(
  base: string,
  tag: string,
  page: number,
): string {
  const url = new URL(
    `/api/v1/hashtag/${encodeURIComponent(tag)}`,
    `${normalizeBaseUrl(base)}/`,
  );
  url.searchParams.set("page", String(page));
  return url.toString();
}

/** A hashtag page answers `{ results: [...] }`. */
function invidiousHashtagItems(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const results = (data as { results?: unknown }).results;
    if (Array.isArray(results)) return results;
  }
  return [];
}

/** Takes from each list in turn, so no single hashtag fills the page. */
function interleaveShortLists(
  lists: readonly UnifiedVideo[][],
  limit: number,
): UnifiedVideo[] {
  const seen = new Set<string>();
  const out: UnifiedVideo[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest && out.length < limit; index += 1) {
    for (const list of lists) {
      const video = list[index];
      if (!video || seen.has(video.videoId)) continue;
      seen.add(video.videoId);
      out.push(video);
      if (out.length >= limit) break;
    }
  }
  return out;
}

const SHORTS_FEED_EMPTY_WARNING =
  "No shorts found for your region right now. Try again later or change trending region in Settings.";

function parseInvidiousShortsList(
  data: unknown,
  limit: number,
  invidiousBase: string,
): UnifiedVideo[] {
  if (!Array.isArray(data)) return [];
  const videos: UnifiedVideo[] = [];
  for (const item of data) {
    const m = mapInvidiousItem(item, invidiousBase);
    if (!m) continue;
    const rawType =
      item && typeof item === "object"
        ? (item as Record<string, unknown>).type
        : undefined;
    if (
      rawType === "shortVideo" ||
      invidiousItemIsDiscoveryShort(item) ||
      isDiscoveryShortVideo(m)
    ) {
      videos.push(m);
      if (videos.length >= limit) break;
    }
  }
  return videos;
}

function parsePipedShortsSearch(
  data: unknown,
  limit: number,
  pipedBase: string,
): { videos: UnifiedVideo[]; continuation: string | null } {
  const items = pipedRootItems(data);
  const videos: UnifiedVideo[] = [];
  for (const item of items) {
    const v = mapPipedItem(item, pipedBase);
    if (!v) continue;
    if (pipedItemIsDiscoveryShort(item) || isDiscoveryShortVideo(v)) {
      videos.push(v);
      if (videos.length >= limit) break;
    }
  }
  return { videos, continuation: pipedNextPage(data) };
}

function mergeDiscoveryShortVideos(
  limit: number,
  seen: Set<string>,
  out: UnifiedVideo[],
  incoming: UnifiedVideo[],
): boolean {
  for (const v of incoming) {
    if (seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    out.push(v);
    if (out.length >= limit) return true;
  }
  return out.length >= limit;
}

function parsePipedTrendingShorts(
  data: unknown,
  limit: number,
  pipedBase: string,
): UnifiedVideo[] {
  const items = Array.isArray(data) ? data : pipedRootItems(data);
  const videos: UnifiedVideo[] = [];
  for (const item of items) {
    const v = mapPipedItem(item, pipedBase);
    if (!v) continue;
    if (pipedItemIsDiscoveryShort(item) || isDiscoveryShortVideo(v)) {
      videos.push(v);
      if (videos.length >= limit) break;
    }
  }
  return videos;
}

function invidiousShortsPage(continuation: string | undefined): number {
  if (!continuation?.startsWith("inv:page:")) return 1;
  const n = Number.parseInt(continuation.slice("inv:page:".length), 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export async function fetchShortsFeed(
  db: AppDb,
  input: ShortsFeedInput,
  overrides?: ProxySourceOverrides,
): Promise<ShortsFeedResult> {
  const region = input.region.toUpperCase();
  const limit = Math.min(40, input.limit ?? 20);
  const key = shortsFeedCacheKey({ ...input, region, limit });
  const fresh = readFreshShortsFeedCache(db, key);
  if (fresh) return fresh;

  const staleShelf =
    input.purpose === "shelf" ? readStaleShortsFeedCache(db, key) : null;

  const inFlight = inFlightShortsFeed.get(key);
  if (inFlight) return staleShelf ?? inFlight;

  const task = (async (): Promise<ShortsFeedResult> => {
    const { pipedBases, invidiousBases } =
      resolveProxyBaseCandidates(overrides);
    const errors: string[] = [];
    let resolved: ShortsFeedResult | null = null;

    const tryInvidious = async (): Promise<ShortsFeedResult | null> => {
      const page = invidiousShortsPage(input.continuation);
      for (const invidiousBase of invidiousBases) {
        if (invidiousPortCollidesWithNextApp(invidiousBase)) {
          errors.push("invidious:port collision with Next.js");
          continue;
        }
        const pages = await Promise.allSettled(
          INVIDIOUS_SHORTS_HASHTAGS.map(async (tag) => {
            acquireUpstreamSlot();
            const json = await fetchJson(
              buildInvidiousHashtagUrl(invidiousBase, tag, page),
              {
                emptyBodyAs: [],
                source: "invidious",
                baseUrl: invidiousBase,
              },
            );
            return parseInvidiousShortsList(
              invidiousHashtagItems(json),
              limit,
              invidiousBase,
            );
          }),
        );
        const lists: UnifiedVideo[][] = [];
        for (const result of pages) {
          if (result.status === "fulfilled") lists.push(result.value);
          else {
            recordUpstreamFailure(
              result.reason,
              "invidious",
              errors,
              invidiousBase,
            );
          }
        }
        const videos = interleaveShortLists(lists, limit);
        if (videos.length === 0) continue;
        return shortsFeedResultSchema.parse({
          videos,
          continuation: `inv:page:${page + 1}`,
          sourceUsed: "invidious",
        });
      }
      return null;
    };

    const tryPiped = async (): Promise<ShortsFeedResult | null> => {
      for (const pipedBase of pipedBases) {
        const discoveryQueries = resolveShortsDiscoveryQueries(input, region);
        const tasteDiscovery = (input.discoveryQueries?.length ?? 0) > 0;

        const fetchPipedSearchShorts = async (
          q: string,
          continuation?: string,
        ): Promise<UnifiedVideo[]> => {
          try {
            acquireUpstreamSlot();
            const searchUrl = buildPipedSearchUrl(
              pipedBase,
              {
                q,
                limit: Math.min(40, limit * 3),
                continuation,
                region,
              },
              "all",
            );
            const json = await fetchJson(searchUrl, {
              source: "piped",
              baseUrl: pipedBase,
            });
            return parsePipedShortsSearch(json, limit, pipedBase).videos;
          } catch (e) {
            recordUpstreamFailure(e, "piped", errors, pipedBase);
            return [];
          }
        };

        if (!input.continuation) {
          const seen = new Set<string>();
          const videos: UnifiedVideo[] = [];

          if (!tasteDiscovery) {
            try {
              acquireUpstreamSlot();
              const trendingJson = await fetchJson(
                buildPipedTrendingUrl(pipedBase, region),
                { emptyBodyAs: [], source: "piped", baseUrl: pipedBase },
              );
              mergeDiscoveryShortVideos(
                limit,
                seen,
                videos,
                parsePipedTrendingShorts(trendingJson, limit, pipedBase),
              );
            } catch (e) {
              recordUpstreamFailure(e, "piped", errors, pipedBase);
            }
          }

          for (const q of discoveryQueries) {
            if (videos.length >= limit) break;
            const found = await fetchPipedSearchShorts(q);
            if (mergeDiscoveryShortVideos(limit, seen, videos, found)) break;
          }

          if (videos.length > 0) {
            return shortsFeedResultSchema.parse({
              videos: videos.slice(0, limit),
              continuation: "piped:search",
              sourceUsed: "piped",
            });
          }
        }

        const pipedContinuation =
          input.continuation === "piped:search"
            ? undefined
            : input.continuation?.startsWith("piped:")
              ? input.continuation.slice("piped:".length)
              : input.continuation;

        for (const q of discoveryQueries) {
          try {
            acquireUpstreamSlot();
            const searchUrl = buildPipedSearchUrl(
              pipedBase,
              {
                q,
                limit: Math.min(40, limit * 3),
                continuation: pipedContinuation,
                region,
              },
              "all",
            );
            const json = await fetchJson(searchUrl, {
              source: "piped",
              baseUrl: pipedBase,
            });
            const { videos, continuation } = parsePipedShortsSearch(
              json,
              limit,
              pipedBase,
            );
            if (videos.length === 0) continue;
            const next =
              continuation && continuation.length > 0
                ? `piped:${continuation}`
                : null;
            return shortsFeedResultSchema.parse({
              videos,
              continuation: next,
              sourceUsed: "piped",
            });
          } catch (e) {
            recordUpstreamFailure(e, "piped", errors, pipedBase);
          }
        }
      }
      return null;
    };

    const continuation = input.continuation ?? "";
    const pipedContinuation =
      continuation === "piped:search" || continuation.startsWith("piped:");
    const invidiousContinuation =
      continuation.startsWith("inv:page:") || continuation === "";

    if (invidiousContinuation) {
      resolved = await tryInvidious();
    }
    if (
      (!resolved || resolved.videos.length === 0) &&
      (pipedContinuation || !continuation)
    ) {
      const fromPiped = await tryPiped();
      if (fromPiped && fromPiped.videos.length > 0) {
        resolved = fromPiped;
      }
    }

    if (!resolved || resolved.videos.length === 0) {
      const stale = readStaleShortsFeedCache(db, key);
      if (stale && stale.videos.length > 0) return stale;
      if (errors.length > 0) {
        throwIfUpstreamFailed(errors, "shorts feed unavailable");
      }
      const fallbackSource =
        pipedBases.length > 0
          ? "piped"
          : invidiousBases.length > 0
            ? "invidious"
            : "piped";
      return shortsFeedResultSchema.parse({
        videos: [],
        continuation: null,
        sourceUsed: liveUpstreamSource(fallbackSource),
        warning: SHORTS_FEED_EMPTY_WARNING,
      });
    }

    const parsed = shortsFeedResultSchema.parse(resolved);
    const videos = filterShortsFeedVideos(parsed.videos);
    const out = { ...parsed, videos };
    if (out.videos.length === 0 && parsed.videos.length > 0) {
      const stale = readStaleShortsFeedCache(db, key);
      if (stale && stale.videos.length > 0) return stale;
    }
    if (out.videos.length > 0) {
      writeCache(
        db,
        key,
        liveUpstreamSource(out.sourceUsed),
        {
          videos: out.videos,
          continuation: out.continuation,
          sourceUsed: liveUpstreamSource(out.sourceUsed),
        },
        "shorts",
        { shortsPurpose: input.purpose ?? "feed" },
      );
    }
    return out;
  })();

  const settled = task.finally(() => {
    inFlightShortsFeed.delete(key);
  });
  inFlightShortsFeed.set(key, settled);
  if (staleShelf?.videos.length) {
    settled.catch((error: unknown) => {
      logger.warn("shorts.shelf_refresh_failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    });
    return { ...staleShelf, warning: undefined };
  }
  return settled;
}
