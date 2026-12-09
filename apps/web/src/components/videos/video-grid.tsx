import {
  VideoCard,
  VideoCardCompact,
  VideoCardShort,
} from "@/components/videos/video-card";
import { cn } from "@/lib/utils";
import type { UnifiedVideo } from "@/server/services/proxy.types";

type VideoGridProps = {
  videos: UnifiedVideo[];
  size?: "default" | "large";
  /** Vertical 9:16 cards in a dense grid (Shorts tab). */
  variant?: "video" | "short";
};

export function videoCardProps(v: UnifiedVideo) {
  return {
    href: `/watch/${v.videoId}`,
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId,
    channelName: v.channelName,
    channelHref: v.channelId
      ? `/channel/${encodeURIComponent(v.channelId)}`
      : undefined,
    thumbnailUrl: v.thumbnailUrl,
    durationSeconds: v.durationSeconds,
    isLive: v.isLive,
    isUpcoming: v.isUpcoming,
    viewCount: v.viewCount,
    publishedText: v.publishedText,
    publishedAt: v.publishedAt,
    recommendationReason: v.recommendationReason,
  };
}

export function VideoGrid({
  videos,
  size = "default",
  variant = "video",
}: VideoGridProps) {
  if (videos.length === 0) {
    return (
      <p className="border-y border-[hsl(var(--border))] py-14 text-center text-sm text-[hsl(var(--muted-foreground))]">
        No videos.
      </p>
    );
  }

  if (variant === "short") {
    return (
      <ul className="ot-video-grid ot-video-grid--short">
        {videos.map((v) => (
          <li key={v.videoId} className="w-full max-w-[210px]">
            <VideoCardShort {...videoCardProps(v)} />
          </li>
        ))}
      </ul>
    );
  }

  const gridClass =
    size === "large" ? "ot-video-grid ot-video-grid--large" : "ot-video-grid";
  return (
    <ul className={gridClass}>
      {videos.map((v) => (
        <li key={v.videoId}>
          <VideoCard {...videoCardProps(v)} />
        </li>
      ))}
    </ul>
  );
}

export function compactCardProps(v: UnifiedVideo) {
  return {
    href: `/watch/${encodeURIComponent(v.videoId)}`,
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId,
    channelName: v.channelName,
    channelHref: v.channelId
      ? `/channel/${encodeURIComponent(v.channelId)}`
      : undefined,
    thumbnailUrl: v.thumbnailUrl,
    durationSeconds: v.durationSeconds,
    isLive: v.isLive,
    isUpcoming: v.isUpcoming,
    publishedText: v.publishedText,
    publishedAt: v.publishedAt,
    viewCount: v.viewCount,
    recommendationReason: v.recommendationReason,
    showChannelAvatar: false,
  };
}

/** One horizontal, snap-scrolling row of videos (home "Shelves" and "Theater" layouts). */
export function VideoShelf({
  videos,
  itemClassName = "w-[clamp(260px,24vw,400px)]",
}: {
  videos: UnifiedVideo[];
  itemClassName?: string;
}) {
  return (
    <ul className="ot-shelf -mx-2 flex scroll-px-2 snap-x snap-mandatory gap-7 overflow-x-auto px-2 pt-2 pb-5">
      {videos.map((v) => (
        <li
          key={v.videoId}
          className={cn("shrink-0 snap-start", itemClassName)}
        >
          <VideoCard {...videoCardProps(v)} />
        </li>
      ))}
    </ul>
  );
}

/** Single column of horizontal rows (home "List" layout). */
export function VideoList({ videos }: { videos: UnifiedVideo[] }) {
  return (
    <ul className="flex flex-col divide-y divide-[hsl(var(--border))]">
      {videos.map((v) => (
        <li key={v.videoId} className="py-3">
          <VideoCardCompact {...compactCardProps(v)} size="large" />
        </li>
      ))}
    </ul>
  );
}

/** Loose masonry columns of floating panels (home "Drift" layout). */
export function VideoDrift({ videos }: { videos: UnifiedVideo[] }) {
  return (
    <ul className="ot-drift">
      {videos.map((v) => (
        <li key={v.videoId} className="ot-panel p-3 pb-4">
          <VideoCard {...videoCardProps(v)} />
        </li>
      ))}
    </ul>
  );
}
