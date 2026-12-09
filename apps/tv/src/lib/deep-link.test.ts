import assert from "node:assert/strict";
import { test } from "node:test";
import { linkedVideo } from "./deep-link.ts";

test("a watch link opens its video, with title and channel", () => {
  assert.deepEqual(linkedVideo("tube.own.tv://watch/dQw4w9WgXcQ?title=Never%20gonna&channel=Rick+Astley"), {
    videoId: "dQw4w9WgXcQ",
    title: "Never gonna",
    channelName: "Rick Astley",
  });
});

test("a watch link without details still opens the video", () => {
  assert.deepEqual(linkedVideo("tube.own.tv://watch/dQw4w9WgXcQ"), {
    videoId: "dQw4w9WgXcQ",
    title: "",
    channelName: undefined,
  });
});

test("anything else is not a video link", () => {
  assert.equal(linkedVideo(null), null);
  assert.equal(linkedVideo("tube.own.tv://"), null);
  assert.equal(linkedVideo("tube.own.tv://watch/"), null);
  assert.equal(linkedVideo("tube.own.tv://watch/../settings"), null);
  assert.equal(linkedVideo("https://example.com/watch/dQw4w9WgXcQ"), null);
});

test("a malformed escape keeps the video", () => {
  assert.equal(linkedVideo("tube.own.tv://watch/dQw4w9WgXcQ?title=%E0%A4%A")?.videoId, "dQw4w9WgXcQ");
});
