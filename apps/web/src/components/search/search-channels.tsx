"use client";

import Link from "next/link";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import { SubscribeButton } from "@/components/channels/subscribe-button";
import { Button } from "@/components/ui/button";
import { formatSubscribersLabel } from "@/lib/video-display";
import type { UnifiedChannel } from "@/server/services/proxy.types";

function channelHref(channelId: string): string {
  return `/channel/${encodeURIComponent(channelId)}`;
}

/** The first channel, large, with a way to follow it. */
function TopChannel({
  channel,
  signedIn,
}: {
  channel: UnifiedChannel;
  signedIn: boolean;
}) {
  const href = channelHref(channel.channelId);
  const subscribers = formatSubscribersLabel(channel.subscriberCount);
  return (
    <article className="flex flex-wrap items-center gap-x-8 gap-y-5 rounded-panel bg-surface p-5 sm:p-6">
      <Link href={href} tabIndex={-1} aria-hidden="true" className="shrink-0">
        <ChannelAvatar
          channelId={channel.channelId}
          name={channel.name}
          avatarUrl={channel.avatarUrl}
          className="size-20 font-display text-3xl sm:size-28 sm:text-[2.875rem]"
        />
      </Link>
      <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-2">
        <span className="text-xs font-bold tracking-[0.1em] text-muted uppercase">
          Channel
        </span>
        <Link
          href={href}
          className="font-display text-[1.75rem] leading-tight font-extrabold break-words hover:underline"
        >
          {channel.name}
        </Link>
        {subscribers ? (
          <span className="text-sm text-fg-2">{subscribers}</span>
        ) : null}
        {channel.description ? (
          <p className="clamp-2 max-w-[60ch] text-sm text-muted">
            {channel.description}
          </p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap gap-2.5">
          {signedIn ? (
            <SubscribeButton
              channelId={channel.channelId}
              className="h-11 px-[18px] text-md"
            />
          ) : null}
          <Button asChild>
            <Link href={href}>Open channel</Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

function ChannelRow({ channel }: { channel: UnifiedChannel }) {
  const subscribers = formatSubscribersLabel(channel.subscriberCount);
  return (
    <Link
      href={channelHref(channel.channelId)}
      className="flex min-h-14 items-center gap-3 rounded-card px-2 py-2 transition-colors hover:bg-raised"
    >
      <ChannelAvatar
        channelId={channel.channelId}
        name={channel.name}
        avatarUrl={channel.avatarUrl}
        loading="lazy"
        className="size-10 text-sm"
      />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-md font-semibold">{channel.name}</span>
        {subscribers ? (
          <span className="truncate text-sm text-muted">{subscribers}</span>
        ) : null}
      </span>
    </Link>
  );
}

/**
 * Channels matching the search, most followed first: the first as a card,
 * the others as a list beside it on wide screens, under it otherwise.
 */
export function SearchChannels({
  channels,
  signedIn,
}: {
  channels: readonly UnifiedChannel[];
  signedIn: boolean;
}) {
  const [top, ...others] = channels;
  if (!top) return null;
  return (
    <section
      aria-labelledby="search-channels-title"
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,880px)_minmax(0,1fr)] xl:gap-8"
    >
      <h2 id="search-channels-title" className="sr-only">
        Channels
      </h2>
      <TopChannel channel={top} signedIn={signedIn} />
      {others.length > 0 ? (
        <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-1">
          {others.map((channel) => (
            <li key={channel.channelId}>
              <ChannelRow channel={channel} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
