import assert from "node:assert/strict";
import { test } from "node:test";
import { createVisibleCommit } from "./visible-commit.ts";

test("covered screens apply only the latest result when revisited", () => {
  const commits = createVisibleCommit();
  const displayed: number[] = [];
  commits.run(() => displayed.push(1), false);
  commits.run(() => displayed.push(2), false);
  assert.deepEqual(displayed, []);
  commits.flush();
  commits.flush();
  assert.deepEqual(displayed, [2]);
});

test("a fresh visible result replaces a queued result from the hidden screen", () => {
  const commits = createVisibleCommit();
  const displayed: number[] = [];
  commits.run(() => displayed.push(1), false);
  commits.run(() => displayed.push(2), true);
  assert.deepEqual(displayed, [2]);
  commits.flush();
  assert.deepEqual(displayed, [2]);
});
