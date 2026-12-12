import { describe, expect, it } from "vitest";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import {
  buildDiscoveryMessages,
  looksLikeKeywordSpam,
  normalizeDiscoverySearches,
  pickDiscoveryVideos,
} from "@/server/themes/discovery-pick";

const video = (
  videoId: string,
  channelId: string,
  extra: Partial<UnifiedVideo> = {},
): UnifiedVideo => ({
  videoId,
  channelId,
  title: `${videoId} title`,
  durationSeconds: 600,
  ...extra,
});

describe("buildDiscoveryMessages", () => {
  it("gives the themes and the channels to avoid", () => {
    const [system, user] = buildDiscoveryMessages(
      [
        {
          slug: "high-tech",
          name: "High-tech",
          description: "",
          examples: ["Linus Tech Tips"],
        },
      ],
      ["Linus Tech Tips", "GOTAGA"],
    );
    expect(system?.content).toContain(
      "- high-tech : High-tech Exemples : Linus Tech Tips.",
    );
    expect(system?.content).not.toContain("Autre");
    expect(user?.content).toBe(
      "Chaînes qu'il connaît déjà : Linus Tech Tips, GOTAGA",
    );
  });
});

describe("normalizeDiscoverySearches", () => {
  it("keeps unique searches and known themes", () => {
    expect(
      normalizeDiscoverySearches(
        {
          searches: [
            { query: "  restauration  de consoles ", theme: "high-tech" },
            { query: "Restauration de consoles", theme: "high-tech" },
            { query: "ab" },
            { query: "cuisine japonaise", theme: "cuisine" },
            { query: "histoire du jeu vidéo", theme: "other" },
          ],
        },
        new Set(["high-tech"]),
      ),
    ).toEqual([
      { query: "restauration de consoles", themeSlug: "high-tech" },
      { query: "cuisine japonaise", themeSlug: null },
      { query: "histoire du jeu vidéo", themeSlug: null },
    ]);
  });
});

describe("looksLikeKeywordSpam", () => {
  it("flags hashtag and separator lists", () => {
    expect(looksLikeKeywordSpam("Build #pc #gaming #rtx")).toBe(true);
    expect(looksLikeKeywordSpam("a | b | c | d | e")).toBe(true);
    expect(looksLikeKeywordSpam("Le meilleur PC | Test complet")).toBe(false);
  });
});

describe("pickDiscoveryVideos", () => {
  it("alternates searches, one video per unknown channel", () => {
    const picked = pickDiscoveryVideos(
      [
        {
          query: "restauration de consoles",
          videos: [
            video("a1", "UCa"),
            video("a2", "UCa"),
            video("known", "UCknown"),
            video("a3", "UCc"),
          ],
        },
        {
          query: "cuisine japonaise",
          videos: [
            video("short", "UCs", { durationSeconds: 45 }),
            video("watched", "UCw"),
            video("spam", "UCx", { title: "#a #b #c" }),
            video("b1", "UCb"),
            video("dup", "UCa"),
          ],
        },
      ],
      {
        channelIds: new Set(["UCknown"]),
        videoIds: new Set(["watched"]),
      },
      10,
    );
    expect(picked.map((item) => item.videoId)).toEqual(["a1", "b1", "a3"]);
    expect(picked[1]?.recommendationReason).toEqual({
      kind: "discovery",
      terms: ["cuisine japonaise"],
    });
  });

  it("stops at the limit", () => {
    const picked = pickDiscoveryVideos(
      [
        {
          query: "q",
          videos: [video("a", "UC1"), video("b", "UC2"), video("c", "UC3")],
        },
      ],
      { channelIds: new Set(), videoIds: new Set() },
      2,
    );
    expect(picked).toHaveLength(2);
  });
});
