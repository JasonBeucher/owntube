import { describe, expect, it } from "vitest";
import { parseChannelRss } from "@/server/subscriptions/channel-rss";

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
