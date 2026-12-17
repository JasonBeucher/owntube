import { afterEach, describe, expect, it, vi } from "vitest";
import {
  channelShortsPlaylistId,
  fetchChannelShortsRss,
  parseChannelRss,
} from "@/server/subscriptions/channel-rss";

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <link rel="alternate" href="https://www.youtube.com/channel/UCchan"/>
 <title>SQUEEZIE</title>
 <entry>
  <id>yt:video:short1</id>
  <yt:videoId>short1</yt:videoId>
  <title>On a testé &amp; adoré</title>
  <link rel="alternate" href="https://www.youtube.com/shorts/short1"/>
  <author><name>SQUEEZIE</name></author>
  <published>2026-12-10T17:00:00+00:00</published>
  <media:group><media:community><media:statistics views="1414412"/></media:community></media:group>
 </entry>
 <entry>
  <id>yt:video:long1</id>
  <yt:videoId>long1</yt:videoId>
  <title>La grande vidéo</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=long1"/>
  <author><name>SQUEEZIE</name></author>
  <published>2026-12-08T18:30:00+00:00</published>
  <media:group><media:community><media:statistics views="2300000"/></media:community></media:group>
 </entry>
 <entry>
  <yt:videoId>broken</yt:videoId>
 </entry>
</feed>`;

describe("parseChannelRss", () => {
  it("reads entries, tells Shorts apart and keeps the view count", () => {
    const entries = parseChannelRss(FEED, "UCchan");
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      isShort: true,
      viewCount: 1414412,
      video: {
        videoId: "short1",
        title: "On a testé & adoré",
        channelId: "UCchan",
        channelName: "SQUEEZIE",
        publishedAt: Date.parse("2026-12-10T17:00:00+00:00") / 1000,
      },
    });
    expect(entries[1]).toMatchObject({
      isShort: false,
      viewCount: 2300000,
      video: { videoId: "long1", title: "La grande vidéo" },
    });
  });

  it("returns nothing for a page that is not a feed", () => {
    expect(parseChannelRss("<html></html>", "UCchan")).toEqual([]);
  });
});

const CHANNEL_ID = "UCWeg2Pkate69NFdBeuRFTAw";

describe("channelShortsPlaylistId", () => {
  it("swaps the channel prefix for the Shorts playlist one", () => {
    expect(channelShortsPlaylistId(CHANNEL_ID)).toBe(
      "UUSHWeg2Pkate69NFdBeuRFTAw",
    );
  });

  it("has no playlist for an id that is not a channel id", () => {
    expect(channelShortsPlaylistId("@squeezie")).toBeNull();
    expect(channelShortsPlaylistId("UCshort")).toBeNull();
  });
});

describe("fetchChannelShortsRss", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the Shorts playlist feed of the channel", async () => {
    const fetchMock = vi.fn(
      async (_url: string | URL) => new Response(FEED, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const entries = await fetchChannelShortsRss(CHANNEL_ID);
    expect(entries?.map((entry) => entry.video.videoId)).toEqual([
      "short1",
      "long1",
    ]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "playlist_id=UUSHWeg2Pkate69NFdBeuRFTAw",
    );
  });

  it("tells a channel without Shorts from a failed request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    expect(await fetchChannelShortsRss(CHANNEL_ID)).toEqual([]);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    );
    expect(await fetchChannelShortsRss(CHANNEL_ID)).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    expect(await fetchChannelShortsRss(CHANNEL_ID)).toBeNull();
  });
});
