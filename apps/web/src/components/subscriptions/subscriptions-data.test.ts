import type { InfiniteData } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  filterChannels,
  type SubscriptionFeedPage,
  withoutChannelUploads,
} from "@/components/subscriptions/subscriptions-data";

const page = (
  videos: { videoId: string; channelId: string }[],
  nextCursor: string | null,
): SubscriptionFeedPage => ({
  videos: videos.map((v) => ({ ...v, title: v.videoId, watched: false })),
  nextCursor,
});

describe("withoutChannelUploads", () => {
  it("drops the channel's videos from every page and keeps the cursors", () => {
    const data: InfiniteData<SubscriptionFeedPage> = {
      pages: [
        page(
          [
            { videoId: "a", channelId: "UC1" },
            { videoId: "b", channelId: "UC2" },
          ],
          "c1",
        ),
        page([{ videoId: "c", channelId: "UC1" }], null),
      ],
      pageParams: [null, "c1"],
    };
    const patched = withoutChannelUploads(data, "UC1");
    expect(patched?.pages.map((p) => p.videos.map((v) => v.videoId))).toEqual([
      ["b"],
      [],
    ]);
    expect(patched?.pages.map((p) => p.nextCursor)).toEqual(["c1", null]);
    expect(patched?.pageParams).toEqual([null, "c1"]);
  });

  it("leaves an empty cache alone", () => {
    expect(withoutChannelUploads(undefined, "UC1")).toBeUndefined();
  });
});

describe("filterChannels", () => {
  const channels = [
    { channelId: "3", channelName: "zebra Talks" },
    { channelId: "1", channelName: "Café Lumière" },
    { channelId: "2", channelName: "Atelier 10" },
    { channelId: "4", channelName: "Atelier 9" },
  ];
  const names = (list: readonly { channelName: string }[]) =>
    list.map((c) => c.channelName);

  it("sorts by name, ignoring case and reading numbers as numbers", () => {
    expect(names(filterChannels(channels, ""))).toEqual([
      "Atelier 9",
      "Atelier 10",
      "Café Lumière",
      "zebra Talks",
    ]);
  });

  it("matches part of a name, without case or accents", () => {
    expect(names(filterChannels(channels, "  cafe lum "))).toEqual([
      "Café Lumière",
    ]);
    expect(names(filterChannels(channels, "ATELIER"))).toEqual([
      "Atelier 9",
      "Atelier 10",
    ]);
    expect(filterChannels(channels, "nothing")).toEqual([]);
  });

  it("doesn't reorder the list it was given", () => {
    filterChannels(channels, "");
    expect(channels[0]?.channelName).toBe("zebra Talks");
  });
});
