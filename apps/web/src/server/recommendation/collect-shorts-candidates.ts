import { desc, eq } from "drizzle-orm";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import { takeNewestVideos } from "@/lib/published-sort-key";
import { settleWithin } from "@/lib/settle-within";
import { filterShortsFeedVideos } from "@/lib/short-video";
import { readChannelMetaByIds } from "@/server/channel-meta/store";
import type { AppDb } from "@/server/db/client";
import { subscriptions } from "@/server/db/schema";
import { latestChannelShorts } from "@/server/recommendation/channel-shorts";
import { useColdStartBlend } from "@/server/recommendation/coldstart";
import type { UserSignals } from "@/server/recommendation/signals";
import {
  fetchShortsFeed,
  type ProxySourceOverrides,
} from "@/server/services/proxy";
import type { UnifiedVideo } from "@/server/services/proxy.types";

const MIN_UNIQUE_SHORTS_FOR_HISTORY_POOL = 8;
const MAX_CHANNEL_SHORTS_FETCHES = 60;
const SHORTS_PER_CHANNEL = 14;
const CHANNEL_FETCH_CONCURRENCY = 12;
/**
 * How long the pool waits for channels never read before. The ones still
 * loading then fill the cache for the next pool instead of holding the page.
 */
const CHANNEL_FETCH_BUDGET_MS = 1_500;

export type ShortsVideoCandidate = { video: UnifiedVideo; source: string };

function withChannelAvatarFallback(
  video: UnifiedVideo,
  channelAvatarUrl: string | undefined,
): UnifiedVideo {
  if (video.channelAvatarUrl || !channelAvatarUrl) return video;
  return { ...video, channelAvatarUrl };
}

function orderedChannelsForShorts(
  db: AppDb,
  userId: number,
  signals: UserSignals,
): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  const add = (channelId: string | undefined) => {
    const id = channelId?.trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    order.push(id);
  };

  const byWeight = [...signals.channelWeights.entries()].sort(
    (a, b) => b[1] - a[1],
  );
  for (const [channelId] of byWeight) add(channelId);
  for (const channelId of signals.channelsOrderedByRecentWatch) {
    add(channelId);
  }
  for (const channelId of signals.interactionInterestChannelIds) {
    add(channelId);
  }

  const subs = db
    .select({
      channelId: subscriptions.channelId,
      subscribedAt: subscriptions.subscribedAt,
    })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.subscribedAt))
    .limit(64)
    .all();
  const sortedSubs = [...subs].sort((a, b) => {
    const wa = signals.channelWeights.get(a.channelId) ?? 0;
    const wb = signals.channelWeights.get(b.channelId) ?? 0;
    if (wb !== wa) return wb - wa;
    return b.subscribedAt - a.subscribedAt;
  });
  for (const row of sortedSubs) add(row.channelId);

  return order.slice(0, MAX_CHANNEL_SHORTS_FETCHES);
}

/**
 * Reads the latest Shorts of each channel, giving up on the slow ones once the
 * budget is spent: a channel missing here is only missing from this pool.
 */
async function channelShortsWithinBudget(
  db: AppDb,
  channels: readonly string[],
): Promise<Map<string, UnifiedVideo[]>> {
  const loaded = new Map<string, UnifiedVideo[]>();
  const all = mapWithConcurrency(
    channels,
    CHANNEL_FETCH_CONCURRENCY,
    async (channelId) => {
      try {
        loaded.set(channelId, await latestChannelShorts(db, channelId));
      } catch {
        // One unreadable feed leaves the other channels in the pool.
      }
    },
  );
  await settleWithin(all, CHANNEL_FETCH_BUDGET_MS);
  return new Map(loaded);
}

/**
 * Shorts from the same channels as home recommendations (history, subs, taste),
 * from each channel's own Shorts instead of long-form home candidates.
 */
export async function collectShortsCandidates(
  db: AppDb,
  userId: number,
  args: {
    region: string;
    overrides?: ProxySourceOverrides;
    signals: UserSignals;
    tasteDiscoveryQueries?: string[];
    blockedChannelIds?: ReadonlySet<string>;
    /** Caps how many channels are read (the home shelf uses a small budget). */
    maxChannels?: number;
  },
): Promise<{
  tagged: ShortsVideoCandidate[];
  recentCoverageByChannel: Map<string, number>;
  coldStart: boolean;
  needDiscoveryBlend: boolean;
}> {
  const {
    region,
    overrides,
    signals,
    tasteDiscoveryQueries,
    blockedChannelIds,
    maxChannels,
  } = args;
  const nowSec = Math.floor(Date.now() / 1000);
  const coldStart = useColdStartBlend(signals.totalWatches);
  const tagged: ShortsVideoCandidate[] = [];
  const recentCoverageByChannel = new Map<string, number>();

  const channelCap = Math.min(
    MAX_CHANNEL_SHORTS_FETCHES,
    Math.max(1, maxChannels ?? MAX_CHANNEL_SHORTS_FETCHES),
  );
  const channels = orderedChannelsForShorts(db, userId, signals).slice(
    0,
    channelCap,
  );
  const readable = channels.filter((id) => !blockedChannelIds?.has(id));
  const shortsByChannel = await channelShortsWithinBudget(db, readable);
  const avatars = readChannelMetaByIds(db, [...shortsByChannel.keys()]);
  for (const channelId of readable) {
    const shorts = takeNewestVideos(
      shortsByChannel.get(channelId) ?? [],
      SHORTS_PER_CHANNEL,
      nowSec,
    );
    const channelAvatarUrl = avatars.get(channelId)?.avatarUrl ?? undefined;
    for (const v of shorts) {
      tagged.push({
        video: withChannelAvatarFallback(v, channelAvatarUrl),
        source: `channel_shorts:${channelId}`,
      });
    }
    if (shorts.length > 0) {
      let hit = 0;
      for (const v of shorts) {
        if (signals.watchedVideoIds.has(v.videoId)) hit += 1;
      }
      recentCoverageByChannel.set(channelId, hit / shorts.length);
    }
  }

  const unique = new Set(tagged.map((t) => t.video.videoId));
  const needDiscoveryBlend = unique.size < MIN_UNIQUE_SHORTS_FOR_HISTORY_POOL;

  if (needDiscoveryBlend) {
    try {
      const discovery = await fetchShortsFeed(
        db,
        {
          region,
          limit: 40,
          discoveryQueries: tasteDiscoveryQueries,
        },
        overrides,
      );
      for (const v of filterShortsFeedVideos(discovery.videos)) {
        if (unique.has(v.videoId)) continue;
        if (v.channelId && blockedChannelIds?.has(v.channelId)) continue;
        unique.add(v.videoId);
        tagged.push({ video: v, source: "shorts_discovery" });
      }
    } catch {
      // optional blend
    }
  }

  return {
    tagged,
    recentCoverageByChannel,
    coldStart,
    needDiscoveryBlend,
  };
}
