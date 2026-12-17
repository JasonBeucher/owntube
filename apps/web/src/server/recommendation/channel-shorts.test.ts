import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearChannelShortsCacheForTests,
  latestChannelShorts,
} from "@/server/recommendation/channel-shorts";
import * as channelRss from "@/server/subscriptions/channel-rss";
import { createTestDb } from "@/test/db";

const CHANNEL_ID = "UCWeg2Pkate69NFdBeuRFTAw";

function rssEntry(videoId: string): channelRss.ChannelRssEntry {
  return {
    video: {
      videoId,
      title: `Titre ${videoId}`,
      channelId: CHANNEL_ID,
      channelName: "SQUEEZIE",
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      publishedAt: 1_797_000_000,
    },
    isShort: true,
    viewCount: 1234,
  };
}

describe("latestChannelShorts", () => {
  beforeEach(() => {
    clearChannelShortsCacheForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("marks the feed's videos as Shorts and keeps their views", async () => {
    const { db } = createTestDb();
    vi.spyOn(channelRss, "fetchChannelShortsRss").mockResolvedValue([
      rssEntry("shortAAAAAA"),
    ]);
    const shorts = await latestChannelShorts(db, CHANNEL_ID);
    expect(shorts).toHaveLength(1);
    expect(shorts[0]).toMatchObject({
      videoId: "shortAAAAAA",
      title: "Titre shortAAAAAA",
      isShort: true,
      viewCount: 1234,
    });
  });

  it("reads a channel once while its list is fresh", async () => {
    const { db } = createTestDb();
    const fetchRss = vi
      .spyOn(channelRss, "fetchChannelShortsRss")
      .mockResolvedValue([rssEntry("shortAAAAAA")]);
    await latestChannelShorts(db, CHANNEL_ID);
    await latestChannelShorts(db, CHANNEL_ID);
    expect(fetchRss).toHaveBeenCalledTimes(1);
  });

  it("serves the expired list at once and reloads it in the background", async () => {
    const { db } = createTestDb();
    const fetchRss = vi
      .spyOn(channelRss, "fetchChannelShortsRss")
      .mockResolvedValueOnce([rssEntry("shortAAAAAA")])
      .mockResolvedValueOnce([rssEntry("shortBBBBBB")]);
    await latestChannelShorts(db, CHANNEL_ID);
    vi.advanceTimersByTime(31 * 60_000);

    const stale = await latestChannelShorts(db, CHANNEL_ID);
    expect(stale.map((video) => video.videoId)).toEqual(["shortAAAAAA"]);
    expect(fetchRss).toHaveBeenCalledTimes(2);

    await vi.waitFor(async () => {
      const reloaded = await latestChannelShorts(db, CHANNEL_ID);
      expect(reloaded.map((video) => video.videoId)).toEqual(["shortBBBBBB"]);
    });
  });

  it("keeps the last list when the feed fails, and waits before asking again", async () => {
    const { db } = createTestDb();
    const fetchRss = vi
      .spyOn(channelRss, "fetchChannelShortsRss")
      .mockResolvedValueOnce([rssEntry("shortAAAAAA")])
      .mockResolvedValue(null);
    await latestChannelShorts(db, CHANNEL_ID);
    vi.advanceTimersByTime(31 * 60_000);
    await latestChannelShorts(db, CHANNEL_ID);
    await vi.waitFor(() => expect(fetchRss).toHaveBeenCalledTimes(2));
    await Promise.resolve();

    const afterFailure = await latestChannelShorts(db, CHANNEL_ID);
    expect(afterFailure.map((video) => video.videoId)).toEqual(["shortAAAAAA"]);
    expect(fetchRss).toHaveBeenCalledTimes(2);
  });

  it("does not ask again for a channel without Shorts for hours", async () => {
    const { db } = createTestDb();
    const fetchRss = vi
      .spyOn(channelRss, "fetchChannelShortsRss")
      .mockResolvedValue([]);
    expect(await latestChannelShorts(db, CHANNEL_ID)).toEqual([]);
    vi.advanceTimersByTime(2 * 60 * 60_000);
    expect(await latestChannelShorts(db, CHANNEL_ID)).toEqual([]);
    expect(fetchRss).toHaveBeenCalledTimes(1);
  });
});
