"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
import { cn } from "@/lib/utils";
import { formatThumbnailBadge } from "@/lib/video-display";
import {
  applyVideoThumbnailImgError,
  preferHeroVideoThumbnailUrl,
  preferHighResVideoThumbnailUrl,
  preferShortVideoThumbnailUrl,
} from "@/lib/video-thumbnail-url";
import { useHoverPreview } from "@/player/react/use-hover-preview";
import { HoverPreview } from "@/player/ui/hover-preview";

export type ThumbnailVariant = "default" | "short" | "hero";

function thumbnailSource(
  url: string | undefined,
  videoId: string,
  variant: ThumbnailVariant,
): string | undefined {
  const tiered =
    variant === "short"
      ? preferShortVideoThumbnailUrl(
          preferHighResVideoThumbnailUrl(url, videoId),
          videoId,
        )
      : variant === "hero"
        ? preferHeroVideoThumbnailUrl(url, videoId)
        : preferHighResVideoThumbnailUrl(url, videoId);
  return toBrowserUpstreamImageUrl(tiered);
}

/** Upstream still of a video, stepping down the tiers when one is missing. */
export function VideoThumbnailImage({
  videoId,
  url,
  variant = "default",
  loading = "lazy",
  fetchPriority = loading === "eager" ? "high" : undefined,
  decoding = "async",
  className,
}: {
  videoId: string;
  url?: string;
  variant?: ThumbnailVariant;
  loading?: "lazy" | "eager";
  /** Defaults to high for an eager still, the browser's choice otherwise. */
  fetchPriority?: "high" | "low";
  /**
   * `async` may paint a frame before the still is decoded, leaving it empty
   * for a moment; `sync` makes that frame wait for it.
   */
  decoding?: "async" | "sync";
  className?: string;
}) {
  const src = thumbnailSource(url, videoId, variant);
  if (!src) return null;
  return (
    // biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain.
    <img
      src={src}
      alt=""
      loading={loading}
      fetchPriority={fetchPriority}
      decoding={decoding}
      data-thumbnail-variant={variant === "short" ? "short" : undefined}
      onError={(event) => applyVideoThumbnailImgError(event.currentTarget)}
      className={cn("size-full object-cover", className)}
    />
  );
}

export type VideoCardVideo = {
  videoId: string;
  title: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  isLive?: boolean;
  isUpcoming?: boolean;
};

/**
 * The framed still of a card. Overlays (badges, progress, a hover preview)
 * are stacked over the image as children.
 */
export function VideoThumbnail({
  video,
  orientation = "landscape",
  loading,
  children,
  className,
}: {
  video: VideoCardVideo;
  orientation?: "landscape" | "portrait";
  loading?: "lazy" | "eager";
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative block overflow-hidden rounded-card bg-raised",
        orientation === "portrait" ? "aspect-[9/16]" : "aspect-video",
        className,
      )}
    >
      <VideoThumbnailImage
        videoId={video.videoId}
        url={video.thumbnailUrl}
        variant={orientation === "portrait" ? "short" : "default"}
        loading={loading}
        className="absolute inset-0"
      />
      {children}
    </span>
  );
}

/** LIVE, Upcoming or the length, in the thumbnail's bottom corner. */
function LengthBadge({ video }: { video: VideoCardVideo }) {
  const label = formatThumbnailBadge(video);
  if (!label) return null;
  return (
    <Badge
      variant={video.isLive ? "live" : "overlay"}
      className="absolute right-2 bottom-2 tabular-nums"
    >
      {label}
    </Badge>
  );
}

/** How far the viewer got, as a bar along the thumbnail's bottom edge. */
function ProgressBar({ progress }: { progress: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-2.5 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/30"
    >
      <span
        className="block h-full rounded-full bg-accent"
        style={{ width: `${Math.round(Math.min(1, progress) * 100)}%` }}
      />
    </span>
  );
}

/**
 * A video as a card: a 16:9 still with the title and meta under it, or a 9:16
 * still (Shorts) with them laid over it. The whole card is one link; `actions`
 * (a menu button) sits beside the title and `overlayAction` (a quick button)
 * in the still's top corner, both outside the link.
 */
export function VideoCard({
  href,
  video,
  orientation = "landscape",
  meta,
  reason,
  progress,
  actions,
  overlayAction,
  loading,
  className,
}: {
  href: string;
  video: VideoCardVideo;
  orientation?: "landscape" | "portrait";
  /** One line under the title: channel, views, date. */
  meta?: string | null;
  /** Why the video is shown, in the reason color. */
  reason?: string | null;
  /** 0..1; draws a progress bar instead of the length. */
  progress?: number | null;
  actions?: ReactNode;
  overlayAction?: ReactNode;
  loading?: "lazy" | "eager";
  className?: string;
}) {
  const showProgress = progress != null && progress > 0;
  const preview = useHoverPreview(video);

  if (orientation === "portrait") {
    return (
      <Link
        href={href}
        className={cn("block rounded-card outline-offset-4", className)}
        {...preview.handlers}
      >
        <VideoThumbnail
          video={video}
          orientation="portrait"
          loading={loading}
          className="card-lift"
        >
          <HoverPreview engine={preview.engine} showing={preview.showing} />
          <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-[rgb(var(--scrim)/0.92)] to-transparent px-3 pt-10 pb-3 text-white">
            <span className="clamp-2 text-sm leading-tight font-bold">
              {video.title}
            </span>
            {meta ? (
              <span className="truncate text-xs text-white/80">{meta}</span>
            ) : null}
          </span>
        </VideoThumbnail>
      </Link>
    );
  }

  return (
    <article
      className={cn("group @container relative", className)}
      {...preview.handlers}
    >
      <Link
        href={href}
        className="flex flex-col gap-2.5 rounded-card outline-offset-4"
      >
        <VideoThumbnail video={video} loading={loading} className="card-lift">
          <HoverPreview engine={preview.engine} showing={preview.showing} />
          {showProgress ? (
            <ProgressBar progress={progress} />
          ) : (
            <LengthBadge video={video} />
          )}
        </VideoThumbnail>
        <span className={cn("flex flex-col gap-1", actions && "pr-9")}>
          <span className="clamp-2 font-display text-md leading-snug font-semibold lg:text-[1.0625rem]">
            {video.title}
          </span>
          {meta ? (
            <span className="truncate text-sm text-muted">{meta}</span>
          ) : null}
          {reason ? (
            <span className="clamp-2 text-sm text-reason">{reason}</span>
          ) : null}
        </span>
      </Link>
      {overlayAction ? (
        <div className="absolute top-2 right-2 z-10">{overlayAction}</div>
      ) : null}
      {actions ? (
        // Level with the title: the still is 9/16 of the card's width tall.
        <div className="absolute top-[calc(56.25cqw+4px)] -right-1.5">
          {actions}
        </div>
      ) : null}
    </article>
  );
}

export function VideoCardSkeleton({
  orientation = "landscape",
  className,
}: {
  orientation?: "landscape" | "portrait";
  className?: string;
}) {
  if (orientation === "portrait") {
    return <Skeleton className={cn("aspect-[9/16]", className)} />;
  }
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-2.5", className)}>
      <Skeleton className="aspect-video" />
      <Skeleton className="h-4 w-11/12 rounded-badge" />
      <Skeleton className="h-3.5 w-3/5 rounded-badge" />
    </div>
  );
}
