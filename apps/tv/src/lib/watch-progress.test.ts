import assert from "node:assert/strict";
import { test } from "node:test";
import { createPlayClock, historyProgress } from "./watch-progress.ts";

test("only the stretches spent playing count as watched", () => {
  const sample = createPlayClock(0, true);
  // Paused 2s into a save interval, resumed 18s later.
  assert.equal(sample(2_000, false), 2_000);
  assert.equal(sample(20_000, true), 2_000);
  assert.equal(sample(25_000, true), 7_000);
});

test("starting paused counts nothing until playback starts", () => {
  const sample = createPlayClock(0, false);
  assert.equal(sample(10_000, true), 0);
  assert.equal(sample(13_000, true), 3_000);
});

test("a video watched to 90% is completed", () => {
  assert.deepEqual(
    historyProgress({
      positionSeconds: 545.7,
      durationSeconds: 600,
      isLive: false,
    }),
    { positionSeconds: 545, videoDurationSeconds: 600, completed: true },
  );
  assert.equal(
    historyProgress({ positionSeconds: 100, durationSeconds: 0, isLive: false })
      .completed,
    false,
  );
});

test("a live stream is saved without length and never completed", () => {
  assert.deepEqual(
    historyProgress({
      positionSeconds: 7_100,
      durationSeconds: 7_200,
      isLive: true,
    }),
    { positionSeconds: 7_100, videoDurationSeconds: 0, completed: false },
  );
});
