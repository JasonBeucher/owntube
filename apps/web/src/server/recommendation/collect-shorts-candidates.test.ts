import { afterEach, describe, expect, it, vi } from "vitest";
import * as channelShorts from "@/server/recommendation/channel-shorts";
import { collectShortsCandidates } from "@/server/recommendation/collect-shorts-candidates";
import type { UserSignals } from "@/server/recommendation/signals";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { createTestDb } from "@/test/db";

const FAST_CHANNEL = "UCfast00000000000000000a";
const SLOW_CHANNEL = "UCslow00000000000000000a";
const BLOCKED_CHANNEL = "UCblocked0000000000000a";

function signalsFor(channelIds: string[], totalWatches = 40): UserSignals {
  return {
    channelWeights: new Map(
      channelIds.map((id, index) => [id, channelIds.length - index]),
    ),
    totalWatches,
    watchedVideoIds: new Set(["fastShort02"]),
    watchedVideoLastSeen: new Map(),
    distinctWatchesByChannel: new Map(),
    totalDistinctVideosWatched: totalWatches,
    channelLastWatchedAt: new Map(),
    channelsOrderedByRecentWatch: channelIds,
    historyChannelIds: new Set(channelIds),
    likedVideoIds: new Set(),
    dislikedVideoIds: new Set(),
    savedVideoIds: new Set(),
    interactionInterestChannelIds: new Set(),
    quickSkipVideoIds: new Set(),
  };
}

function shortsOf(channelId: string, prefix: string, count: number) {
  return Array.from(
    { length: count },
    (_, index): UnifiedVideo => ({
      videoId: `${prefix}Short${String(index + 1).padStart(2, "0")}`,
      title: `${prefix} ${index + 1}`,
      channelId,
      publishedAt: 1_797_000_000 - index * 3600,
      isShort: true,
    }),
  );
}

describe("collectShortsCandidates", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("takes the Shorts of the viewer's channels, skipping blocked ones", async () => {
    const { db } = createTestDb();
    const readShorts = vi
      .spyOn(channelShorts, "latestChannelShorts")
      .mockImplementation(async (_db, channelId) =>
        shortsOf(channelId, channelId === FAST_CHANNEL ? "fast" : "other", 10),
      );

    const result = await collectShortsCandidates(db, 1, {
      region: "FR",
      signals: signalsFor([FAST_CHANNEL, BLOCKED_CHANNEL]),
      blockedChannelIds: new Set([BLOCKED_CHANNEL]),
    });

    expect(readShorts).toHaveBeenCalledTimes(1);
    expect(result.tagged).toHaveLength(10);
    expect(result.tagged[0]).toMatchObject({
      source: `channel_shorts:${FAST_CHANNEL}`,
      video: { videoId: "fastShort01", isShort: true },
    });
    expect(result.needDiscoveryBlend).toBe(false);
    // One of the ten shorts read is already in the watch history.
    expect(result.recentCoverageByChannel.get(FAST_CHANNEL)).toBeCloseTo(0.1);
  });

  it("stops waiting for a slow channel once the budget is spent", async () => {
    vi.useFakeTimers();
    const { db } = createTestDb();
    vi.spyOn(channelShorts, "latestChannelShorts").mockImplementation(
      (_db, channelId) =>
        channelId === SLOW_CHANNEL
          ? new Promise<UnifiedVideo[]>(() => {})
          : Promise.resolve(shortsOf(channelId, "fast", 10)),
    );

    const pending = collectShortsCandidates(db, 1, {
      region: "FR",
      signals: signalsFor([SLOW_CHANNEL, FAST_CHANNEL]),
    });
    await vi.advanceTimersByTimeAsync(1_500);
    const result = await pending;

    expect(
      new Set(result.tagged.map((candidate) => candidate.video.channelId)),
    ).toEqual(new Set([FAST_CHANNEL]));
  });
});
