import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatAgo,
  formatCountLabel,
  formatPublished,
  formatSpeed,
  formatSubscribers,
  formatViews,
} from "./format.ts";

const NOW = Date.UTC(2026, 9, 26, 12);

test("seconds and milliseconds produce the same publication label", (context) => {
  context.mock.method(Date, "now", () => NOW);
  const twoDaysAgo = NOW / 1000 - 2 * 86_400;
  assert.equal(formatAgo(twoDaysAgo), "2 days ago");
  assert.equal(formatAgo(twoDaysAgo * 1000), "2 days ago");
  assert.equal(
    formatPublished({ publishedText: String(twoDaysAgo * 1000) }),
    "2 days ago",
  );
  assert.equal(
    formatPublished({
      publishedText: new Date(twoDaysAgo * 1000).toISOString(),
    }),
    "2 days ago",
  );
});

test("invalid and future dates never masquerade as just now", (context) => {
  context.mock.method(Date, "now", () => NOW);
  for (const timestamp of [
    0,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    NOW / 1000 + 3_600,
  ]) {
    assert.equal(formatAgo(timestamp), null);
  }
  assert.equal(
    formatPublished({
      publishedAt: NOW / 1000 + 3_600,
      publishedText: "8 months ago",
    }),
    "8 months ago",
  );
  assert.equal(formatAgo(NOW / 1000 - 30), "just now");
});

test("the upstream placeholder date is hidden instead of reading just now", (context) => {
  context.mock.method(Date, "now", () => NOW);
  assert.equal(
    formatPublished({
      publishedAt: NOW / 1000,
      publishedText: "0 seconds ago",
    }),
    null,
  );
  assert.equal(
    formatPublished({ publishedText: "Streamed 0 seconds ago" }),
    null,
  );
  assert.equal(formatPublished({ publishedAt: NOW / 1000 - 30 }), "just now");
});

test("counts read singular for one and plural otherwise", () => {
  assert.equal(formatCountLabel(1, "like"), "1 like");
  assert.equal(formatCountLabel(1_200, "like"), "1.2K likes");
  assert.equal(formatCountLabel(1, "reply", "replies"), "1 reply");
  assert.equal(formatCountLabel(3, "reply", "replies"), "3 replies");
  assert.equal(formatCountLabel(undefined, "like"), null);
  assert.equal(formatSubscribers(1), "1 subscriber");
  assert.equal(formatSubscribers(5_600_000), "5.6M subscribers");
  assert.equal(formatViews(1), "1 view");
  assert.equal(formatViews(0), null);
});

test("playback speeds share one label", () => {
  assert.equal(formatSpeed(1), "Normal");
  assert.equal(formatSpeed(0.5), "0.5×");
  assert.equal(formatSpeed(1.25), "1.25×");
});
