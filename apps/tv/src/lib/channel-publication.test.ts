import assert from "node:assert/strict";
import { test } from "node:test";
import type { UnifiedVideo } from "./api.ts";
import {
  resolveChannelPublicationDates,
  sortChannelVideos,
} from "./channel-publication.ts";

const video = (
  videoId: string,
  overrides: Partial<UnifiedVideo> = {},
): UnifiedVideo => ({ videoId, title: videoId, ...overrides });

test("an old featured upload cannot head Latest videos with a placeholder date", async () => {
  const original = [
    video("featured", {
      publishedAt: 1_793_039_308,
      publishedText: "0 seconds ago",
    }),
    video("recent", {
      publishedAt: 1_792_866_508,
      publishedText: "2 days ago",
    }),
  ];
  const resolved = await resolveChannelPublicationDates(
    original,
    async (id) => {
      assert.equal(id, "featured");
      return { publishedAt: 1_769_817_600, publishedText: "8 months ago" };
    },
  );
  const sorted = sortChannelVideos(resolved);
  assert.deepEqual(
    sorted.map((entry) => entry.videoId),
    ["recent", "featured"],
  );
  assert.equal(sorted[1]?.publishedText, "8 months ago");
  assert.equal(original[0]?.publishedText, "0 seconds ago");
});

test("normal dates, live streams and premieres need no extra requests", async () => {
  const original = [
    video("recent", { publishedText: "1 minute ago" }),
    video("live", { publishedText: "0 seconds ago", isLive: true }),
    video("upcoming", { publishedText: "0 seconds ago", isUpcoming: true }),
  ];
  let reads = 0;
  assert.deepEqual(
    await resolveChannelPublicationDates(original, async () => {
      reads++;
      return {};
    }),
    original,
  );
  assert.equal(reads, 0);
});

test("ambiguous pages make at most two detail requests and hide unverified dates", async () => {
  let reads = 0;
  const resolved = await resolveChannelPublicationDates(
    Array.from({ length: 5 }, (_, index) =>
      video(String(index), {
        publishedAt: 1_793_039_308,
        publishedText: "0 seconds ago",
      }),
    ),
    async () => {
      reads++;
      if (reads === 1) throw new Error("upstream unavailable");
      return { publishedAt: 1_793_039_308, publishedText: "0 seconds ago" };
    },
  );
  assert.equal(reads, 2);
  assert.ok(
    resolved.every(
      (entry) =>
        entry.publishedAt === undefined && entry.publishedText === undefined,
    ),
  );
});

test("loaded pages keep live streams first and upload order stable for equal dates", () => {
  const original = [
    video("old", { publishedAt: 100 }),
    video("recent", { publishedAt: 300 }),
    video("live", { isLive: true }),
    video("same-date", { publishedAt: 300 }),
    video("unknown"),
  ];
  assert.deepEqual(
    sortChannelVideos(original).map((entry) => entry.videoId),
    ["live", "recent", "same-date", "old", "unknown"],
  );
  assert.equal(original[0]?.videoId, "old");
});
