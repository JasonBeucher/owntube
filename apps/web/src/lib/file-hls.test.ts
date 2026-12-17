import { describe, expect, it } from "vitest";
import {
  fileHlsMasterPlaylist,
  fileHlsMasterUrl,
  fileHlsMediaPath,
  fileHlsMediaPlaylist,
  fileHlsMediaPlaylistUri,
  fileHlsPlaylists,
  fileHlsSources,
} from "@/lib/file-hls";
import type { VideoDetail } from "@/server/services/proxy.types";

type Source = VideoDetail["videoSources"][number];

const ranges = {
  initRange: { start: 0, end: 739 },
  indexRange: { start: 740, end: 1119 },
};

function picture(over: Partial<Source> & { quality: string }): Source {
  return {
    url: `https://rr1---sn-a.googlevideo.com/videoplayback?itag=${over.quality}`,
    mimeType: 'video/mp4; codecs="avc1.4D401F"',
    videoOnly: true,
    bitrate: 1_900_000,
    fps: 30,
    width: 720,
    height: 1280,
    ...ranges,
    ...over,
  };
}

function sound(over: Partial<Source> = {}): Source {
  return {
    url: "https://rr1---sn-a.googlevideo.com/videoplayback?itag=140",
    mimeType: 'audio/mp4; codecs="mp4a.40.2"',
    bitrate: 130_000,
    ...ranges,
    ...over,
  };
}

function detail(over: Partial<VideoDetail>): VideoDetail {
  return {
    videoId: "abcdefghijk",
    title: "A short",
    audioSources: [sound()],
    videoSources: [],
    sourceUsed: "invidious",
    ...over,
  };
}

describe("fileHlsSources", () => {
  const rungs = [
    picture({ quality: "1080p60", bitrate: 3_900_000, fps: 60 }),
    picture({ quality: "720p60", bitrate: 2_700_000, fps: 60 }),
    picture({ quality: "720p", bitrate: 1_900_000 }),
    picture({ quality: "360p", bitrate: 330_000 }),
  ];

  it("starts on the richest picture that still loads fast, then the others", () => {
    const sources = fileHlsSources(detail({ videoSources: rungs }), 1080);
    expect(sources?.videos.map((video) => video.bitrate)).toEqual([
      1_900_000, 330_000, 2_700_000, 3_900_000,
    ]);
    expect(sources?.audio.codec).toBe("mp4a.40.2");
  });

  it("stops at the height asked for", () => {
    const sources = fileHlsSources(detail({ videoSources: rungs }), 720);
    expect(sources?.videos.map((video) => video.rung)).toEqual([720, 360, 720]);
    expect(
      fileHlsSources(detail({ videoSources: rungs }), null)?.videos,
    ).toHaveLength(4);
  });

  it("keeps the lowest picture when all are above the height asked for", () => {
    const sources = fileHlsSources(detail({ videoSources: rungs }), 240);
    expect(sources?.videos.map((video) => video.rung)).toEqual([360]);
  });

  it("keeps only H.264 files that tell where their index is", () => {
    const sources = fileHlsSources(
      detail({
        videoSources: [
          picture({ quality: "720p" }),
          picture({
            quality: "1080p",
            mimeType: 'video/webm; codecs="vp9"',
            bitrate: 3_000_000,
          }),
          picture({
            quality: "480p",
            mimeType: 'video/mp4; codecs="av01.0.04M.08"',
          }),
          picture({ quality: "360p", indexRange: undefined }),
          picture({ quality: "240p", videoOnly: false }),
        ],
      }),
      null,
    );
    expect(sources?.videos.map((video) => video.rung)).toEqual([720]);
  });

  it("keeps the richest of two files of one rung and frame rate", () => {
    const sources = fileHlsSources(
      detail({
        videoSources: [
          picture({ quality: "720p", bitrate: 1_500_000 }),
          picture({ quality: "720p", bitrate: 1_900_000 }),
        ],
      }),
      null,
    );
    expect(sources?.videos.map((video) => video.bitrate)).toEqual([1_900_000]);
  });

  it("takes the original AAC track, never Opus", () => {
    const sources = fileHlsSources(
      detail({
        videoSources: [picture({ quality: "720p" })],
        audioSources: [
          sound({
            url: "https://rr1---sn-a.googlevideo.com/videoplayback?itag=251",
            mimeType: 'audio/webm; codecs="opus"',
            audioTrackDisplayName: "French (original)",
          }),
          sound({
            url: "https://rr1---sn-a.googlevideo.com/videoplayback?itag=140&lang=en",
            audioTrackDisplayName: "English",
            language: "en",
          }),
          sound({
            url: "https://rr1---sn-a.googlevideo.com/videoplayback?itag=140&lang=fr",
            audioTrackDisplayName: "French (original)",
            language: "fr",
          }),
        ],
      }),
      null,
    );
    expect(sources?.audio.url).toContain("lang=fr");
  });

  it("gives nothing without a picture and a sound it can use, or for a live", () => {
    const videoSources = [picture({ quality: "720p" })];
    expect(fileHlsSources(detail({ videoSources: [] }), null)).toBeNull();
    expect(
      fileHlsSources(detail({ videoSources, audioSources: [] }), null),
    ).toBeNull();
    expect(
      fileHlsSources(
        detail({
          videoSources,
          audioSources: [sound({ mimeType: 'audio/webm; codecs="opus"' })],
        }),
        null,
      ),
    ).toBeNull();
    expect(
      fileHlsSources(detail({ videoSources, isLive: true }), null),
    ).toBeNull();
  });
});

const origin = "https://tube.example";
const proxied = (url: string) => {
  const source = new URL(url);
  return `${origin}/invidious/videoplayback${source.search}&host=${source.hostname}`;
};

describe("fileHlsMediaPath", () => {
  it("is the app's path to a file read from its googlevideo host", () => {
    expect(
      fileHlsMediaPath(
        `${origin}/invidious/videoplayback?itag=136&host=rr1---sn-a.googlevideo.com`,
        origin,
      ),
    ).toBe("/invidious/videoplayback?itag=136&host=rr1---sn-a.googlevideo.com");
  });

  it("refuses any other address", () => {
    for (const url of [
      "https://rr1---sn-a.googlevideo.com/videoplayback?itag=136",
      `${origin}/invidious/videoplayback?itag=136`,
      `${origin}/invidious/api/v1/videos/x?host=a.googlevideo.com`,
      `https://elsewhere.example/invidious/videoplayback?host=a.googlevideo.com`,
      "not a url",
    ]) {
      expect(fileHlsMediaPath(url, origin)).toBeNull();
    }
    expect(
      fileHlsMediaPath(`${origin}/invidious/videoplayback?host=a`, ""),
    ).toBeNull();
  });
});

describe("fileHlsPlaylists and fileHlsMasterPlaylist", () => {
  const sources = fileHlsSources(
    detail({
      videoSources: [
        picture({
          quality: "1080p60",
          bitrate: 3_900_000,
          fps: 60,
          width: 1080,
          height: 1920,
          mimeType: 'video/mp4; codecs="avc1.64002A"',
        }),
        picture({ quality: "720p", bitrate: 1_900_000 }),
      ],
    }),
    1080,
  );
  if (!sources) throw new Error("expected sources");

  it("names one playlist per file", () => {
    const playlists = fileHlsPlaylists(sources, proxied, origin);
    expect(playlists?.audio.uri).toBe(
      `/file-hls?src=${encodeURIComponent("/invidious/videoplayback?itag=140&host=rr1---sn-a.googlevideo.com")}&init=0-739&index=740-1119`,
    );
    expect(playlists?.videos).toHaveLength(2);
  });

  it("gives nothing when a file is not read through the app's direct path", () => {
    expect(fileHlsPlaylists(sources, (url) => url, origin)).toBeNull();
  });

  it("lists the starting variant first, all sharing the sound", () => {
    const playlists = fileHlsPlaylists(sources, proxied, origin);
    if (!playlists) throw new Error("expected playlists");
    const lines = fileHlsMasterPlaylist(playlists).trimEnd().split("\n");
    expect(lines.slice(0, 3)).toEqual([
      "#EXTM3U",
      "#EXT-X-VERSION:7",
      "#EXT-X-INDEPENDENT-SEGMENTS",
    ]);
    expect(lines[3]).toBe(
      `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Audio",DEFAULT=YES,AUTOSELECT=YES,URI="${playlists.audio.uri}"`,
    );
    expect(lines[4]).toBe(
      '#EXT-X-STREAM-INF:BANDWIDTH=2030000,CODECS="avc1.4D401F,mp4a.40.2",RESOLUTION=720x1280,FRAME-RATE=30.000,AUDIO="audio"',
    );
    expect(lines[5]).toBe(playlists.videos[0]?.uri);
    expect(lines[6]).toBe(
      '#EXT-X-STREAM-INF:BANDWIDTH=4030000,CODECS="avc1.64002A,mp4a.40.2",RESOLUTION=1080x1920,FRAME-RATE=60.000,AUDIO="audio"',
    );
    expect(lines).toHaveLength(8);
  });
});

describe("fileHlsMediaPlaylist", () => {
  it("maps the header, then each fragment as a byte range of the file", () => {
    const mediaPath =
      "/invidious/videoplayback?itag=136&host=rr1---sn-a.googlevideo.com";
    expect(
      fileHlsMediaPlaylist(mediaPath, { start: 0, end: 739 }, [
        { offset: 1120, size: 883339, durationSeconds: 3.6666666 },
        { offset: 884459, size: 974118, durationSeconds: 5.2666666 },
      ]),
    ).toBe(
      [
        "#EXTM3U",
        "#EXT-X-VERSION:7",
        "#EXT-X-TARGETDURATION:6",
        "#EXT-X-MEDIA-SEQUENCE:0",
        "#EXT-X-PLAYLIST-TYPE:VOD",
        "#EXT-X-INDEPENDENT-SEGMENTS",
        `#EXT-X-MAP:URI="${mediaPath}",BYTERANGE="740@0"`,
        "#EXTINF:3.66667,",
        "#EXT-X-BYTERANGE:883339@1120",
        mediaPath,
        "#EXTINF:5.26667,",
        "#EXT-X-BYTERANGE:974118@884459",
        mediaPath,
        "#EXT-X-ENDLIST",
        "",
      ].join("\n"),
    );
  });
});

describe("fileHlsMasterUrl and fileHlsMediaPlaylistUri", () => {
  it("addresses the master playlist by video and height", () => {
    expect(fileHlsMasterUrl("abcdefghijk", 1080, origin)).toBe(
      "https://tube.example/file-hls?v=abcdefghijk&max=1080",
    );
    expect(fileHlsMasterUrl("abcdefghijk", null, origin)).toBe(
      "https://tube.example/file-hls?v=abcdefghijk",
    );
  });

  it("carries the file and its ranges", () => {
    const uri = fileHlsMediaPlaylistUri(
      "/invidious/videoplayback?a=1&host=h",
      ranges,
    );
    const query = new URL(uri, origin).searchParams;
    expect(query.get("src")).toBe("/invidious/videoplayback?a=1&host=h");
    expect(query.get("init")).toBe("0-739");
    expect(query.get("index")).toBe("740-1119");
  });
});
