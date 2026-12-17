"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  type ContinueWatchingItem,
  describeVideo,
  formatTimeLeft,
} from "@/components/home/home-rows";
import { Rail, RailItem } from "@/components/ui/rail";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoCard, VideoCardSkeleton } from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { WatchLaterButton } from "@/components/videos/watch-later-button";
import { gradientForChannelId, initialsFromLabel } from "@/lib/channel-avatar";
import { toBrowserChannelAvatarUrl } from "@/lib/channel-avatar-proxy";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import { formatViews } from "@/lib/video-display";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Card widths in a row: about three and a half 16:9 cards on a laptop. */
const LANDSCAPE_ITEM = "w-[clamp(260px,26vw,400px)]";
const PORTRAIT_ITEM = "w-[clamp(180px,20vw,300px)]";
const CHANNEL_ITEM = "w-[clamp(168px,14vw,220px)]";

const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g"] as const;

export function watchHref(videoId: string): string {
  return `/watch/${encodeURIComponent(videoId)}`;
}

/** A row's place while its source loads: the title and a few blank cards. */
export function RailSkeleton({
  title,
  orientation = "landscape",
}: {
  title: ReactNode;
  orientation?: "landscape" | "portrait" | "channel";
}) {
  return (
    <div aria-busy="true">
      <Rail title={title}>
        {SKELETON_KEYS.map((key) => (
          <RailItem
            key={key}
            className={
              orientation === "portrait"
                ? PORTRAIT_ITEM
                : orientation === "channel"
                  ? CHANNEL_ITEM
                  : LANDSCAPE_ITEM
            }
          >
            {orientation === "channel" ? (
              <Skeleton className="h-28" />
            ) : (
              <VideoCardSkeleton
                orientation={
                  orientation === "portrait" ? "portrait" : "landscape"
                }
              />
            )}
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}

/** What a card says under its title in each row. */
export type CardMeta = "date" | "views";

/** A row of 16:9 video cards with their option menus. */
export function VideoRail({
  title,
  subtitle,
  seeAllHref,
  videos,
  meta = "date",
  signedIn,
  recommended = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  seeAllHref?: string;
  videos: readonly UnifiedVideo[];
  meta?: CardMeta;
  signedIn: boolean;
  /** Cards from the recommendation feed: they can be dismissed. */
  recommended?: boolean;
}) {
  return (
    <Rail title={title} subtitle={subtitle} seeAllHref={seeAllHref}>
      {videos.map((video) => (
        <RailItem key={video.videoId} className={LANDSCAPE_ITEM}>
          <FeedVideoCard
            video={video}
            meta={meta}
            signedIn={signedIn}
            recommended={recommended}
          />
        </RailItem>
      ))}
    </Rail>
  );
}

/** A long-form video card, as rows and the grid show it. */
export function FeedVideoCard({
  video,
  meta,
  signedIn,
  recommended,
}: {
  video: UnifiedVideo;
  meta: CardMeta;
  signedIn: boolean;
  recommended: boolean;
}) {
  // The reason a video was picked shows in its menu, not on the card.
  const reason = video.recommendationReason
    ? formatRecommendationReason(video.recommendationReason)
    : null;
  const actionVideo = {
    videoId: video.videoId,
    title: video.title,
    channelId: video.channelId,
    channelName: video.channelName,
    durationSeconds: video.durationSeconds,
  };
  return (
    <VideoCard
      href={watchHref(video.videoId)}
      video={video}
      meta={describeVideo(video, {
        views: meta === "views",
        date: meta === "date",
      })}
      overlayAction={signedIn ? <WatchLaterButton video={actionVideo} /> : null}
      actions={
        signedIn ? (
          <VideoCardMenu
            recommended={recommended}
            reason={reason}
            video={actionVideo}
          />
        ) : null
      }
    />
  );
}

export function ContinueWatchingRail({
  items,
}: {
  items: readonly ContinueWatchingItem[];
}) {
  return (
    <Rail title="Continue watching" seeAllHref="/library">
      {items.map((item) => (
        <RailItem key={item.videoId} className={LANDSCAPE_ITEM}>
          <VideoCard
            href={watchHref(item.videoId)}
            video={{
              videoId: item.videoId,
              title: item.title,
              thumbnailUrl: item.thumbnailUrl,
            }}
            progress={item.progress}
            meta={
              item.remainingSeconds !== null
                ? formatTimeLeft(item.remainingSeconds)
                : item.channelName
            }
            actions={
              <VideoCardMenu
                video={{
                  videoId: item.videoId,
                  title: item.title,
                  channelId:
                    item.channelId === "unknown" ? undefined : item.channelId,
                  channelName:
                    item.channelName === item.channelId
                      ? undefined
                      : item.channelName,
                }}
              />
            }
          />
        </RailItem>
      ))}
    </Rail>
  );
}

/** Shorts as 9:16 cards; each opens the Shorts player on that video. */
export function ShortsRail({ videos }: { videos: readonly UnifiedVideo[] }) {
  return (
    <Rail title="Shorts" seeAllHref="/shorts">
      {videos.map((video) => (
        <RailItem key={video.videoId} className={PORTRAIT_ITEM}>
          <VideoCard
            orientation="portrait"
            href={`/shorts?v=${encodeURIComponent(video.videoId)}`}
            video={video}
            meta={formatViews(video.viewCount)}
          />
        </RailItem>
      ))}
    </Rail>
  );
}

export type SubscribedChannel = {
  channelId: string;
  channelName: string;
  avatarUrl: string | null;
};

function ChannelTile({ channel }: { channel: SubscribedChannel }) {
  const avatar = toBrowserChannelAvatarUrl(channel.avatarUrl);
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
      {avatar ? (
        // biome-ignore lint/performance/noImgElement: channel avatar through the app's avatar proxy.
        <img
          src={avatar}
          alt=""
          loading="lazy"
          className="relative size-9 rounded-full bg-white/10 object-cover"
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

export function ChannelsRail({
  channels,
}: {
  channels: readonly SubscribedChannel[];
}) {
  return (
    <Rail title="Your channels" seeAllHref="/subscriptions">
      {channels.map((channel) => (
        <RailItem key={channel.channelId} className={CHANNEL_ITEM}>
          <ChannelTile channel={channel} />
        </RailItem>
      ))}
    </Rail>
  );
}
