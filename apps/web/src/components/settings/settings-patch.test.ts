import { describe, expect, it } from "vitest";
import {
  applySettingsPatch,
  queriesAffectedBy,
  type SettingsData,
} from "@/components/settings/settings-patch";

describe("queriesAffectedBy", () => {
  it("refreshes nothing for settings each playback plan reads itself", () => {
    expect(
      queriesAffectedBy({
        theme: "light",
        defaultPlaybackQuality: "720p",
        sponsorBlockAutoSkip: false,
      }),
    ).toEqual([]);
  });

  it("refreshes the feeds that use the region", () => {
    expect(queriesAffectedBy({ trendingRegion: "FR" })).toEqual([
      "feed.home",
      "trending.list",
      "shorts.feed",
      "taste.deck",
    ]);
  });

  it("merges the queries of several keys without repeats", () => {
    expect(
      queriesAffectedBy({
        pipedBaseUrls: ["https://a"],
        preferredPipedBaseUrl: "https://a",
        hideRestrictedVideos: false,
      }),
    ).toEqual(["settings.get", "feed.home", "trending.list", "subscriptions"]);
  });

  it("ignores keys sent as undefined", () => {
    expect(queriesAffectedBy({ trendingRegion: undefined })).toEqual([]);
  });
});

describe("applySettingsPatch", () => {
  const current = {
    theme: "system",
    trendingRegion: "US",
    sponsorBlockEnabled: true,
  } as SettingsData;

  it("replaces the patched keys and keeps the rest", () => {
    expect(
      applySettingsPatch(current, {
        theme: "dark",
        sponsorBlockEnabled: false,
        trendingRegion: undefined,
      }),
    ).toEqual({
      theme: "dark",
      trendingRegion: "US",
      sponsorBlockEnabled: false,
    });
  });

  it("does not mutate the cached object", () => {
    applySettingsPatch(current, { theme: "light" });
    expect(current.theme).toBe("system");
  });
});
