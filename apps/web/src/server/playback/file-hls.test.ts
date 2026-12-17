import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearFileHlsPlaylistsForTests,
  fileHlsMediaFileFromQuery,
  fileHlsMediaPlaylistOf,
  knownFileHlsMaster,
  prepareFileHls,
} from "@/server/playback/file-hls";
import { openGooglevideoStream } from "@/server/services/googlevideo-stream";
import type { VideoDetail } from "@/server/services/proxy.types";

vi.mock("@/server/services/googlevideo-stream", async (original) => ({
  ...(await original<typeof import("@/server/services/googlevideo-stream")>()),
  openGooglevideoStream: vi.fn(),
}));

const origin = {
  appOrigin: "https://tube.example",
  requestHost: "tube.example",
};
const HOST = "rr1---sn-a.googlevideo.com";

/** A `sidx` box listing one fragment of 500 bytes and 2 seconds. */
function indexBox(): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(44));
  view.setUint32(0, 44);
  for (const [at, letter] of [..."sidx"].entries()) {
    view.setUint8(4 + at, letter.charCodeAt(0));
  }
  view.setUint32(16, 1000);
  view.setUint16(30, 1);
  view.setUint32(32, 500);
  view.setUint32(36, 2000);
  return view.buffer;
}

function indexAnswer(status = 206) {
  return {
    status,
    contentType: "video/mp4",
    acceptRanges: "bytes",
    contentRange: null,
    contentLength: null,
    body: new Response(indexBox()).body as ReadableStream<Uint8Array>,
  };
}

function query(over: Record<string, string> = {}): URLSearchParams {
  return new URLSearchParams({
    src: `/invidious/videoplayback?itag=136&host=${HOST}`,
    init: "0-739",
    index: "740-783",
    ...over,
  });
}

beforeEach(() => {
  clearFileHlsPlaylistsForTests();
  vi.mocked(openGooglevideoStream).mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("fileHlsMediaFileFromQuery", () => {
  it("names the googlevideo file behind the app's own path", () => {
    const media = fileHlsMediaFileFromQuery(query(), origin.appOrigin);
    expect(media?.file.toString()).toBe(
      `https://${HOST}/videoplayback?itag=136`,
    );
    expect(media?.indexRange).toEqual({ start: 740, end: 783 });
  });

  it("refuses any other address, and ranges it cannot read", () => {
    const refused: Record<string, string>[] = [
      { src: `https://${HOST}/videoplayback?itag=136` },
      { src: `//elsewhere.example/invidious/videoplayback?host=${HOST}` },
      { src: "/invidious/videoplayback?itag=136&host=example.org" },
      { src: `/invidious/api/v1/videos/x?host=${HOST}` },
      { init: "739-0" },
      { index: "740-" },
      { index: "0-99999999" },
    ];
    for (const over of refused) {
      expect(
        fileHlsMediaFileFromQuery(query(over), origin.appOrigin),
      ).toBeNull();
    }
  });
});

describe("fileHlsMediaPlaylistOf", () => {
  const media = () => {
    const file = fileHlsMediaFileFromQuery(query(), origin.appOrigin);
    if (!file) throw new Error("expected a file");
    return file;
  };

  it("writes the playlist from the file's index, read once", async () => {
    vi.mocked(openGooglevideoStream).mockImplementation(async () =>
      indexAnswer(),
    );
    const [first, second] = await Promise.all([
      fileHlsMediaPlaylistOf(media()),
      fileHlsMediaPlaylistOf(media()),
    ]);
    expect(first).toContain("#EXT-X-BYTERANGE:500@784");
    expect(second).toBe(first);
    expect(await fileHlsMediaPlaylistOf(media())).toBe(first);
    expect(openGooglevideoStream).toHaveBeenCalledTimes(1);
    expect(vi.mocked(openGooglevideoStream).mock.calls[0]?.[1]).toEqual({
      range: "bytes=740-783",
      accept: null,
    });
  });

  it("gives nothing, and tries again later, when the index cannot be read", async () => {
    vi.mocked(openGooglevideoStream).mockResolvedValueOnce(null);
    expect(await fileHlsMediaPlaylistOf(media())).toBeNull();
    vi.mocked(openGooglevideoStream).mockResolvedValueOnce(indexAnswer(200));
    expect(await fileHlsMediaPlaylistOf(media())).toBeNull();
    vi.mocked(openGooglevideoStream).mockRejectedValueOnce(new Error("down"));
    expect(await fileHlsMediaPlaylistOf(media())).toBeNull();
    vi.mocked(openGooglevideoStream).mockResolvedValueOnce(indexAnswer());
    expect(await fileHlsMediaPlaylistOf(media())).toContain("#EXTINF:2.00000,");
  });
});

describe("prepareFileHls", () => {
  const ranges = {
    initRange: { start: 0, end: 739 },
    indexRange: { start: 740, end: 783 },
  };
  const detail: VideoDetail = {
    videoId: "abcdefghijk",
    title: "A short",
    sourceUsed: "invidious",
    videoSources: [
      {
        url: `https://${HOST}/videoplayback?itag=136`,
        quality: "720p",
        mimeType: 'video/mp4; codecs="avc1.4D401F"',
        videoOnly: true,
        bitrate: 1_900_000,
        ...ranges,
      },
    ],
    audioSources: [
      {
        url: `https://${HOST}/videoplayback?itag=140`,
        mimeType: 'audio/mp4; codecs="mp4a.40.2"',
        bitrate: 130_000,
        ...ranges,
      },
    ],
  };

  it("writes the master playlist and reads the first playlists ahead", async () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    vi.mocked(openGooglevideoStream).mockImplementation(async () =>
      indexAnswer(),
    );
    const master = prepareFileHls(detail, 1080, origin);
    expect(master).toContain("#EXT-X-STREAM-INF:BANDWIDTH=2030000");
    expect(knownFileHlsMaster("abcdefghijk", 1080, origin.appOrigin)).toBe(
      master,
    );
    expect(knownFileHlsMaster("abcdefghijk", 720, origin.appOrigin)).toBeNull();
    const asked = vi
      .mocked(openGooglevideoStream)
      .mock.calls.map(([file]) => file.searchParams.get("itag"));
    expect(asked.sort()).toEqual(["136", "140"]);
  });

  it("forgets a master playlist after half an hour", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    vi.mocked(openGooglevideoStream).mockImplementation(async () =>
      indexAnswer(),
    );
    vi.useFakeTimers();
    prepareFileHls(detail, 1080, origin);
    vi.advanceTimersByTime(29 * 60_000);
    expect(
      knownFileHlsMaster("abcdefghijk", 1080, origin.appOrigin),
    ).not.toBeNull();
    vi.advanceTimersByTime(2 * 60_000);
    expect(
      knownFileHlsMaster("abcdefghijk", 1080, origin.appOrigin),
    ).toBeNull();
  });

  it("writes nothing for a video without such files", () => {
    vi.stubEnv("INVIDIOUS_BASE_URL", "http://192.168.1.11:3210");
    expect(
      prepareFileHls({ ...detail, audioSources: [] }, 1080, origin),
    ).toBeNull();
    expect(openGooglevideoStream).not.toHaveBeenCalled();
    expect(
      knownFileHlsMaster("abcdefghijk", 1080, origin.appOrigin),
    ).toBeNull();
  });
});
