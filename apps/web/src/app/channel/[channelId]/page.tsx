import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ChannelContent } from "@/app/channel/[channelId]/channel-content";
import { ChannelHero } from "@/app/channel/[channelId]/channel-hero";
import { channelPageInputSchema } from "@/server/services/proxy.types";
import { createCaller } from "@/server/trpc/caller";
import { getViewer } from "@/server/viewer";

type ChannelPageProps = {
  params: Promise<{ channelId: string }>;
};

function parseChannelId(raw: string): string | null {
  const parsed = channelPageInputSchema.shape.channelId.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * The channel's details and first videos, fetched once per request for
 * `generateMetadata` and the page.
 */
const loadChannel = cache(async (channelId: string) => {
  const caller = await createCaller();
  return caller.channel.page({ channelId });
});

export async function generateMetadata({
  params,
}: ChannelPageProps): Promise<Metadata> {
  const channelId = parseChannelId((await params).channelId);
  if (!channelId) return { title: "Channel" };
  try {
    const page = await loadChannel(channelId);
    return { title: page.name ?? "Channel" };
  } catch {
    return { title: "Channel" };
  }
}

export default async function ChannelPage({ params }: ChannelPageProps) {
  const channelId = parseChannelId((await params).channelId);
  if (!channelId) notFound();
  const [page, viewer] = await Promise.all([
    loadChannel(channelId),
    getViewer(),
  ]);
  const signedIn = viewer !== null;

  return (
    <div className="flex flex-col pb-6">
      <ChannelHero
        channelId={page.channelId}
        name={page.name ?? page.channelId}
        description={page.description}
        avatarUrl={page.avatarUrl}
        bannerUrl={page.bannerUrl}
        subscriberCount={page.subscriberCount}
        signedIn={signedIn}
      />
      <ChannelContent firstPage={page} signedIn={signedIn} />
    </div>
  );
}
