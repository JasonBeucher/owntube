import assert from "node:assert/strict";
import { test } from "node:test";
import { playFromUpNext } from "./play-queue.ts";

const video = (videoId: string) => ({ videoId });
const ids = (list: { videoId: string }[]) => list.map((item) => item.videoId);

test("a video already queued later is jumped to, not duplicated", () => {
  const playlist = [video("a"), video("b"), video("c"), video("d")];
  const next = playFromUpNext(playlist, 0, video("c"));
  assert.deepEqual(ids(next.playlist), ["a", "b", "c", "d"]);
  assert.equal(next.index, 2);
});

test("a related video plays next and keeps the rest of the queue", () => {
  const playlist = [video("a"), video("b"), video("c")];
  const next = playFromUpNext(playlist, 1, video("x"));
  assert.deepEqual(ids(next.playlist), ["a", "b", "x", "c"]);
  assert.equal(next.index, 2);
});

test("only the part of the queue still ahead counts as queued", () => {
  const playlist = [video("a"), video("b"), video("c")];
  const next = playFromUpNext(playlist, 1, video("a"));
  assert.deepEqual(ids(next.playlist), ["a", "b", "a", "c"]);
  assert.equal(next.index, 2);
});
