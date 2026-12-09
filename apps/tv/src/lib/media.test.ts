// Run with `pnpm test` (node --test, no bundler): pure helpers only.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { VideoDetail } from "./api.ts";
import { captionAt, parseVtt } from "./captions.ts";
import { buildStreamOptions, pickInitialOption } from "./streams.ts";

const detail = (overrides: Partial<VideoDetail>): VideoDetail => ({
  videoId: "dQw4w9WgXcQ",
  title: "t",
  audioSources: [],
  videoSources: [],
  sourceUsed: "piped",
  ...overrides,
});

test("stream options: HLS first, muxed beats split at equal height", () => {
  const options = buildStreamOptions(
    detail({
      hlsUrl: "https://x.test/master.m3u8",
      audioSources: [
        { url: "https://x.test/a.webm", mimeType: 'audio/webm; codecs="opus"' },
        {
          url: "https://x.test/a.m4a",
          mimeType: 'audio/mp4; codecs="mp4a.40.2"',
        },
      ],
      videoSources: [
        {
          url: "https://x.test/360.mp4",
          quality: "360p",
          mimeType: 'video/mp4; codecs="avc1.4d401e, mp4a.40.2"',
        },
        {
          url: "https://x.test/1080.webm",
          quality: "1080p",
          videoOnly: true,
          mimeType: 'video/webm; codecs="vp9"',
        },
        {
          url: "https://x.test/1080.mp4",
          quality: "1080p",
          videoOnly: true,
          mimeType: 'video/mp4; codecs="avc1.640028"',
        },
        {
          url: "https://x.test/360v.mp4",
          quality: "360p",
          videoOnly: true,
          mimeType: 'video/mp4; codecs="avc1"',
        },
      ],
    }),
  );
  assert.deepEqual(
    options.map((option) => `${option.kind}:${option.label}`),
    ["auto:Auto", "split:1080p", "muxed:360p"],
  );
  const split = options[1];
  assert.equal(split?.kind === "split" && split.url, "https://x.test/1080.mp4");
  assert.equal(
    split?.kind === "split" && split.audioUrl,
    "https://x.test/a.m4a",
  );
});

test("initial option honours a lower quality cap", () => {
  const options = buildStreamOptions(
    detail({
      hlsUrl: "https://x.test/master.m3u8",
      videoSources: [
        { url: "https://x.test/720.mp4", quality: "720p" },
        { url: "https://x.test/360.mp4", quality: "360p" },
      ],
    }),
  );
  assert.equal(options[pickInitialOption(options, "1080p")]?.kind, "auto");
  assert.equal(options[pickInitialOption(options, "480p")]?.label, "360p");
  assert.equal(options[pickInitialOption(options, "720p")]?.label, "720p");
});

test("DASH is playable without a file extension and precedes split tracks", () => {
  const options = buildStreamOptions(
    detail({
      dashUrl: "https://upstream.test/api/manifest/dash/id/video",
      audioSources: [
        { url: "https://upstream.test/audio", mimeType: "audio/mp4" },
      ],
      videoSources: [
        {
          url: "https://upstream.test/video",
          quality: "1080p",
          videoOnly: true,
          mimeType: 'video/mp4; codecs="avc1.640028"',
        },
      ],
    }),
  );
  assert.equal(options[0]?.kind, "auto");
  assert.equal(
    options[0]?.kind === "auto" && options[0].mimeType,
    "application/dash+xml",
  );
  assert.equal(pickInitialOption(options, "1080p"), 0);
  assert.equal(options[1]?.kind, "split");
});

test("explicit quality limits preserve a combined audio/video fallback", () => {
  const options = buildStreamOptions(
    detail({
      dashUrl: "https://upstream.test/manifest.mpd",
      videoSources: [
        {
          url: "https://upstream.test/360.mp4",
          quality: "360p",
          mimeType: 'video/mp4; codecs="avc1.4d401e, mp4a.40.2"',
        },
      ],
    }),
  );
  assert.equal(
    options[pickInitialOption(options, "360p-muxed")]?.kind,
    "muxed",
  );
  assert.equal(options[pickInitialOption(options, "480p")]?.label, "360p");
});

test("vtt: parses cues, strips tags, collapses roll-up duplicates", () => {
  const cues = parseVtt(
    [
      "WEBVTT",
      "",
      "00:00:01.000 --> 00:00:04.000 align:start",
      "hello <c>world</c> &amp; co",
      "",
      "00:00:03.500 --> 00:00:06.000",
      "hello world & co",
      "second line",
      "",
      "01:00:00.000 --> 01:00:01.500",
      "late",
    ].join("\n"),
  );
  assert.equal(cues.length, 3);
  assert.equal(captionAt(cues, 2), "hello world & co");
  assert.equal(captionAt(cues, 3.7), "hello world & co\nsecond line");
  assert.equal(captionAt(cues, 3600.5), "late");
  assert.equal(captionAt(cues, 10), "");
});
