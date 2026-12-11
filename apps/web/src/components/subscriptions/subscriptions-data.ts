import type { InfiniteData } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";

type SubscriptionsOutputs = inferRouterOutputs<AppRouter>["subscriptions"];

export type SubscriptionFeedPage = SubscriptionsOutputs["mergedFeedInfinite"];
export type SubscriptionFeedVideo = SubscriptionFeedPage["videos"][number];
export type SubscribedChannel = SubscriptionsOutputs["listDetailed"][number];

/**
 * The cached feed without one channel's uploads, for the moment the viewer
 * unsubscribes: the server would leave them out of the next fetch anyway.
 */
export function withoutChannelUploads(
  data: InfiniteData<SubscriptionFeedPage> | undefined,
  channelId: string,
): InfiniteData<SubscriptionFeedPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      videos: page.videos.filter((video) => video.channelId !== channelId),
    })),
  };
}

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** Lower case without accents, so "Cafe" finds "Café". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Channels in alphabetical order, keeping those whose name contains `query`. */
export function filterChannels<T extends { channelName: string }>(
  channels: readonly T[],
  query: string,
): T[] {
  const needle = fold(query.trim());
  const sorted = [...channels].sort((a, b) =>
    byName.compare(a.channelName, b.channelName),
  );
  if (!needle) return sorted;
  return sorted.filter((channel) => fold(channel.channelName).includes(needle));
}
