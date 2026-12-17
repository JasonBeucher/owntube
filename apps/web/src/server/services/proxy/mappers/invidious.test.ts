import { describe, expect, it } from "vitest";
import { mapInvidiousVideo } from "@/server/services/proxy/mappers/invidious";

const file = (itag: number) =>
  `https://rr1---sn-a.googlevideo.com/videoplayback?itag=${itag}`;

describe("mapInvidiousVideo, fragmented files", () => {
  const detail = mapInvidiousVideo(
    {
      videoId: "abcdefghijk",
      title: "A short",
      adaptiveFormats: [
        {
          url: file(140),
          type: 'audio/mp4; codecs="mp4a.40.2"',
          bitrate: "130209",
          init: "0-722",
          index: "723-934",
        },
        {
          url: file(136),
          type: 'video/mp4; codecs="avc1.4D401F"',
          bitrate: "1904182",
          fps: 30,
          size: "720x1280",
          qualityLabel: "720p",
          init: "0-739",
          index: "740-1119",
        },
        {
          url: file(18),
          type: 'video/mp4; codecs="avc1.42001E"',
          qualityLabel: "360p",
          init: "739-0",
          index: "soon",
        },
      ],
    },
    "http://192.168.1.11:3210",
  );

  it("keeps where each file holds its header and its fragment index", () => {
    expect(detail?.audioSources[0]).toMatchObject({
      initRange: { start: 0, end: 722 },
      indexRange: { start: 723, end: 934 },
    });
    expect(detail?.videoSources[0]).toMatchObject({
      initRange: { start: 0, end: 739 },
      indexRange: { start: 740, end: 1119 },
      width: 720,
      height: 1280,
    });
  });

  it("drops a range it cannot read", () => {
    expect(detail?.videoSources[1]?.initRange).toBeUndefined();
    expect(detail?.videoSources[1]?.indexRange).toBeUndefined();
    expect(detail?.videoSources[1]?.width).toBeUndefined();
  });
});
