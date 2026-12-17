import type { Metadata } from "next";
import { headers } from "next/headers";
import { VIDEO_ID_PATTERN } from "@/app/watch/[videoId]/load-watch";
import {
  placeRequestedShortFirst,
  shortCardFromVideoDetail,
} from "@/lib/shorts-deep-link";
import { prepareShortsFeedVideos } from "@/lib/shorts-feed-presentation";
import { ShortsFeed } from "@/player/ui/shorts-feed";
import { getDb } from "@/server/db/client";
import { loadPlayback } from "@/server/playback/load-plan";
import {
  buildShortsExclusionSet,
  fetchShortsFeedForViewer,
} from "@/server/recommendation/shorts-feed";
import { loadShortSeenVideoIds } from "@/server/recommendation/shorts-seen";
import { requestOriginFromHeaders } from "@/server/request-origin";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import {
  getUserProxyOverrides,
  normalizeTrendingRegionStored,
} from "@/server/settings/profile";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Shorts" };

/** Shorts in the first page, rendered with the page. */
const FIRST_PAGE = 24;

/**
 * Builds the first page of shorts with the page, minus what the viewer has
 * already seen, plus the first short's playback plan so it starts without
 * another round trip. `?v=` puts a shared short first, seen or not.
 */
export default async function ShortsPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string | string[] }>;
}) {
  const { v } = await searchParams;
  const requestedId =
    typeof v === "string" && VIDEO_ID_PATTERN.test(v.trim())
      ? v.trim()
      : undefined;

  const db = getDb();
  const viewer = await getViewer();
  const origin = requestOriginFromHeaders(await headers());
  const region = viewer
    ? normalizeTrendingRegionStored(viewer.settings.trendingRegion)
    : "US";
  const overrides = getUserProxyOverrides(db, viewer?.userId ?? null);
  const excludedSet =
    buildShortsExclusionSet(db, viewer?.userId ?? null) ?? new Set<string>();
  // The feed leaves the whole watch history out of every page it returns, so
  // the client is only told the shorts seen lately: the history of an imported
  // Takeout is tens of thousands of ids, far too many to ship with the page.
  const seenShorts = viewer
    ? [...loadShortSeenVideoIds(db, viewer.userId)]
    : [];

  const playbackFor = (videoId: string) =>
    loadPlayback(
      db,
      { videoId, purpose: "short" },
      viewer ? { userId: viewer.userId, settings: viewer.settings } : null,
      origin,
    ).catch(() => null);

  // A shared short is usually not in the feed (seen, or outside the pool),
  // so it loads alongside the feed and goes first.
  const requested = requestedId
    ? playbackFor(requestedId)
    : Promise.resolve(null);

  let items: UnifiedVideo[] = [];
  let cursor: string | null | undefined;
  try {
    const page = await fetchShortsFeedForViewer(
      db,
      viewer?.userId ?? null,
      { region, limit: FIRST_PAGE },
      overrides,
    );
    items = prepareShortsFeedVideos(page.videos, FIRST_PAGE).filter(
      (video) => !excludedSet.has(video.videoId),
    );
    cursor = page.continuation ?? null;
  } catch {
    // The client asks for the first page itself.
    cursor = undefined;
  }

  const requestedPlayback = await requested;
  if (requestedId) {
    const card =
      items.find((video) => video.videoId === requestedId) ??
      (requestedPlayback?.detail
        ? shortCardFromVideoDetail(requestedPlayback.detail)
        : null);
    if (card) items = placeRequestedShortFirst(items, card);
  }

  const first = items[0];
  const firstPlayback = !first
    ? null
    : first.videoId === requestedId
      ? requestedPlayback
      : await playbackFor(first.videoId);

  return (
    <ShortsFeed
      region={region}
      initialItems={items}
      initialCursor={cursor}
      initialExcluded={seenShorts}
      initialVideoId={requestedId}
      initialPlan={firstPlayback?.result}
      signedIn={viewer !== null}
    />
  );
}
