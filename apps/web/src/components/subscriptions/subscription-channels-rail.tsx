"use client";

import Link from "next/link";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import { Rail, RailItem } from "@/components/ui/rail";
import { gradientForChannelId, initialsFromLabel } from "@/lib/channel-avatar";
import { formatCompactCount } from "@/lib/video-display";

/** Same width as the channel tiles on the home page. */
const TILE_ITEM = "w-[clamp(168px,14vw,220px)]";

export type ChannelRailEntry = {
  channelId: string;
  channelName: string;
  avatarUrl: string | null;
};

function ChannelTile({ channel }: { channel: ChannelRailEntry }) {
  const initial = initialsFromLabel(channel.channelName).charAt(0);
  return (
    <Link
      href={`/channel/${encodeURIComponent(channel.channelId)}`}
      className="relative flex h-28 flex-col justify-between overflow-hidden rounded-card p-3.5 text-white"
      style={{ background: gradientForChannelId(channel.channelId) }}
    >
      {/* Mutes the brand gradients so a row of tiles stays calm. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[rgb(var(--scrim)/0.55)]"
      />
      <span
        aria-hidden="true"
        className="absolute -top-1 right-3 font-display text-[64px] leading-none font-extrabold text-white/15"
      >
        {initial}
      </span>
      {channel.avatarUrl ? (
        <ChannelAvatar
          channelId={channel.channelId}
          name={channel.channelName}
          avatarUrl={channel.avatarUrl}
          loading="lazy"
          className="relative size-9 bg-white/10"
        />
      ) : (
        <span aria-hidden="true" />
      )}
      <span className="relative truncate font-display text-lg leading-tight font-bold">
        {channel.channelName}
      </span>
    </Link>
  );
}

/**
 * The channels followed, most recent first, each opening its channel page.
 * When the row holds only part of them, a last tile opens the full list.
 */
export function SubscriptionChannelsRail({
  channels,
  total,
  onShowAll,
}: {
  channels: readonly ChannelRailEntry[];
  total: number;
  onShowAll: () => void;
}) {
  const hidden = total - channels.length;
  return (
    <Rail title="Your channels">
      {channels.map((channel) => (
        <RailItem key={channel.channelId} className={TILE_ITEM}>
          <ChannelTile channel={channel} />
        </RailItem>
      ))}
      {hidden > 0 ? (
        <RailItem className={TILE_ITEM}>
          <button
            type="button"
            onClick={onShowAll}
            className="flex h-28 w-full flex-col justify-end rounded-card bg-raised p-3.5 text-left transition-colors hover:bg-raised-hover"
          >
            <span className="font-display text-lg leading-tight font-bold">
              {formatCompactCount(hidden)} more
            </span>
            <span className="text-sm text-muted">See all channels</span>
          </button>
        </RailItem>
      ) : null}
    </Rail>
  );
}
