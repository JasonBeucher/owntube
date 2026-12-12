import { describe, expect, it } from "vitest";
import {
  describeImportResult,
  describePart,
  describeReplace,
  partsIn,
} from "@/components/library/takeout-summary";
import type { TakeoutBundle } from "@/lib/takeout-archive";

const BUNDLE: TakeoutBundle = {
  history: [
    {
      videoId: "dQw4w9WgXcQ",
      channelId: null,
      videoTitle: null,
      channelName: null,
      watchedAt: 1,
    },
  ],
  subscriptions: [],
  playlists: [
    {
      name: "Mix",
      videos: [
        { videoId: "aaaaaaaaaaa", addedAt: 1 },
        { videoId: "bbbbbbbbbbb", addedAt: 1 },
      ],
    },
  ],
  watchLater: [{ videoId: "ccccccccccc", addedAt: 1 }],
};

describe("takeout summary", () => {
  it("lists the parts the export holds", () => {
    expect(partsIn(BUNDLE)).toEqual(["history", "playlists", "watchLater"]);
    expect(describePart("playlists", BUNDLE)).toEqual({
      label: "Playlists",
      detail: "1 playlist · 2 videos",
    });
  });

  it("says what replacing deletes", () => {
    expect(describeReplace(["history", "watchLater"])).toBe(
      "Deletes your history and your Watch later list first.",
    );
    expect(describeReplace(["subscriptions", "playlists"])).toBe(
      "Deletes your subscriptions first, and empties your playlists that have the same name as one in the export.",
    );
    expect(describeReplace(["playlists"])).toBe(
      "Empties your playlists that have the same name as one in the export first.",
    );
  });

  it("sums up an import", () => {
    expect(
      describeImportResult({
        history: { added: 1948, updated: 32899 },
        subscriptions: { added: 0 },
        playlists: { created: 56, videosAdded: 1038 },
        watchLater: { added: 1 },
      }),
    ).toBe(
      "Imported: 1,948 videos added to your history, 32,899 history entries completed, 56 new playlists, 1,038 videos added to playlists, 1 video saved to Watch later.",
    );
    expect(
      describeImportResult({
        history: { added: 0, updated: 0 },
        subscriptions: { added: 0 },
        playlists: { created: 0, videosAdded: 0 },
        watchLater: { added: 0 },
      }),
    ).toBe("Everything in this export was already here.");
  });
});
