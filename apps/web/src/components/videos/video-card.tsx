import Link from "next/link";
import { AddToQueueButton } from "@/components/player/add-to-queue-button";
import { ChannelAvatarCircle } from "@/components/videos/channel-avatar-circle";
import { VideoCardActionsMenu } from "@/components/videos/video-card-actions-menu";
import { VideoCardDurationBadge } from "@/components/videos/video-card-duration-badge";
import { VideoCardMarkWatchedButton } from "@/components/videos/video-card-mark-watched-button";
import { VideoCardThumbnailImg } from "@/components/videos/video-card-thumbnail-img";
import { VideoCardThumbnailInteractive } from "@/components/videos/video-card-thumbnail-interactive";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import {
  formatPublishedAbsoluteLabel,
  formatPublishedDebugTitle,
  formatPublishedLabel,
  formatViews,
} from "@/lib/video-display";
import type { RecommendationReason } from "@/server/services/proxy.types";

const FRAME_CLASS =
  "ot-video-card-thumbnail relative w-full overflow-hidden rounded-[var(--radius-card)] bg-[hsl(var(--muted))]";
const MARK_WATCHED_CLASS =
  "absolute left-2 top-2 z-20 flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100";

/** "1.2M views · 3 days ago" — the medium line of a wall label. */
function WorkMediumLine({
  viewCount,
  publishedText,
  publishedAt,
  className,
}: {
  viewCount?: number;
  publishedText?: string;
  publishedAt?: number;
  className: string;
}) {
  const viewsLabel = formatViews(viewCount);
  const publishedLabel = formatPublishedLabel(publishedText, publishedAt);
  if (!viewsLabel && !publishedLabel) return null;
  const publishedTitle =
    formatPublishedDebugTitle(publishedText, publishedAt) ??
    formatPublishedAbsoluteLabel(publishedAt) ??
    undefined;
  return (
    <p className={className}>
      {viewsLabel}
      {viewsLabel && publishedLabel ? (
        <span className="mx-1.5" aria-hidden>
          ·
        </span>
      ) : null}
      {publishedLabel ? (
        <span title={publishedTitle}>{publishedLabel}</span>
      ) : null}
    </p>
  );
}

function ChannelCredit({
  channel,
  channelHref,
}: {
  channel: string;
  channelHref?: string;
}) {
  return channelHref ? (
    <Link
      href={channelHref}
      className="hover:underline hover:underline-offset-2"
    >
      {channel}
    </Link>
  ) : (
    channel
  );
}

type VideoCardProps = {
  href: string;
  /** When set, thumbnail hover (1s) plays an inline preview with mute control. */
  videoId?: string;
  title: string;
  channelId?: string;
  channelName?: string;
  channelHref?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  isLive?: boolean;
  isUpcoming?: boolean;
  viewCount?: number;
  /** Relative or textual publish date from upstream (`publishedText`). */
  publishedText?: string;
  /** Unix seconds when available (preferred for accurate relative display). */
  publishedAt?: number;
  /** Personalized feed only — printed as the label's credit line. */
  recommendationReason?: RecommendationReason;
};

/**
 * A work on the wall: 16:9 frame, then its label (title → channel → views ·
 * date → recommendation reason).
 */
export function VideoCard({
  href,
  videoId,
  title,
  channelId,
  channelName,
  channelHref,
  thumbnailUrl,
  durationSeconds,
  isLive,
  isUpcoming,
  viewCount,
  publishedText,
  publishedAt,
  recommendationReason,
}: VideoCardProps) {
  const channel = channelName ?? "Unknown channel";
  const frameClass = `${FRAME_CLASS} aspect-video`;
  const imgClass = "h-full w-full object-cover";

  return (
    <article className="ot-video-card group flex flex-col gap-3.5 text-left">
      {videoId ? (
        <div className="relative">
          <VideoCardThumbnailInteractive
            href={href}
            videoId={videoId}
            thumbnailUrl={thumbnailUrl}
            durationSeconds={durationSeconds}
            isLive={isLive}
            isUpcoming={isUpcoming}
            disableHoverPreview={isLive === true}
            thumbClassName={frameClass}
            imgClassName={imgClass}
          />
          <VideoCardMarkWatchedButton
            videoId={videoId}
            channelId={channelId}
            className={MARK_WATCHED_CLASS}
          />
        </div>
      ) : (
        <Link href={href} prefetch={false} className="block">
          <div className={frameClass}>
            {thumbnailUrl ? (
              <VideoCardThumbnailImg url={thumbnailUrl} className={imgClass} />
            ) : null}
            <VideoCardDurationBadge
              durationSeconds={durationSeconds}
              isLive={isLive}
              isUpcoming={isUpcoming}
              className="bottom-2 right-2 px-1.5 py-0.5 text-xs"
            />
          </div>
        </Link>
      )}
      <div className="relative min-w-0 pr-8">
        <Link href={href} prefetch={false} className="block min-w-0">
          <h3 className="ot-video-card-title m-0 text-[0.9375rem] font-semibold leading-[1.3]">
            {title}
          </h3>
        </Link>
        {videoId ? (
          <VideoCardActionsMenu
            videoId={videoId}
            videoTitle={title}
            channelId={channelId}
            channelName={channelName}
            className="absolute -right-1.5 -top-1.5"
          />
        ) : null}
        <p className="mt-1.5 truncate text-sm text-[hsl(var(--foreground))]">
          <ChannelCredit channel={channel} channelHref={channelHref} />
        </p>
        <WorkMediumLine
          viewCount={viewCount}
          publishedText={publishedText}
          publishedAt={publishedAt}
          className="mt-0.5 truncate text-xs tabular-nums text-[hsl(var(--muted-foreground))]"
        />
        {recommendationReason ? (
          <p className="mt-2.5 flex items-baseline gap-2 text-xs leading-snug text-[hsl(var(--muted-foreground))]">
            <span className="line-clamp-2">
              {formatRecommendationReason(recommendationReason)}
            </span>
          </p>
        ) : null}
      </div>
    </article>
  );
}

type VideoCardShortProps = {
  href: string;
  videoId?: string;
  title: string;
  channelId?: string;
  channelName?: string;
  channelHref?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  isLive?: boolean;
  isUpcoming?: boolean;
  viewCount?: number;
  publishedText?: string;
  publishedAt?: number;
  /** Personalized feed only — surfaced as a "why recommended" line in the menu. */
  recommendationReason?: RecommendationReason;
  /** Show channel name under the title (e.g. search). Off on channel pages. */
  showChannelMeta?: boolean;
  /** Full-width card for the home Shorts shelf (no 210px cap). */
  layout?: "default" | "shelf";
};

/** A vertical work: 9:16 frame with a short label. */
export function VideoCardShort({
  href,
  videoId,
  title,
  channelId,
  channelName,
  channelHref,
  thumbnailUrl,
  durationSeconds,
  isLive,
  isUpcoming,
  viewCount,
  publishedText,
  publishedAt,
  recommendationReason,
  showChannelMeta = false,
  layout = "default",
}: VideoCardShortProps) {
  const channel = channelName ?? "Unknown channel";
  const frameWrapClass =
    layout === "shelf"
      ? "relative w-full"
      : "relative mx-auto w-full max-w-[210px]";

  return (
    <article className="ot-video-card group flex flex-col gap-3 text-left">
      <div className={frameWrapClass}>
        <Link href={href} prefetch={false} className="block">
          <div className={`${FRAME_CLASS} aspect-[9/16]`}>
            {thumbnailUrl ? (
              <VideoCardThumbnailImg
                url={thumbnailUrl}
                videoId={videoId}
                variant="short"
                className="h-full w-full object-cover object-center"
              />
            ) : null}
            <VideoCardDurationBadge
              durationSeconds={durationSeconds}
              isLive={isLive}
              isUpcoming={isUpcoming}
              className="bottom-1.5 right-1.5 px-1.5 py-px text-[11px]"
            />
          </div>
        </Link>
        <VideoCardMarkWatchedButton
          videoId={videoId}
          channelId={channelId}
          className={MARK_WATCHED_CLASS}
        />
      </div>
      <div className="relative min-w-0 pr-7">
        <Link href={href} prefetch={false} className="block min-w-0">
          <p className="ot-video-card-title m-0 text-sm font-semibold leading-[1.3]">
            {title}
          </p>
        </Link>
        {videoId ? (
          <VideoCardActionsMenu
            videoId={videoId}
            videoTitle={title}
            channelId={channelId}
            channelName={channelName}
            recommendationReason={recommendationReason}
            className="absolute -right-2 -top-1.5"
          />
        ) : null}
        {showChannelMeta ? (
          <p className="mt-1 truncate text-xs text-[hsl(var(--foreground))]">
            <ChannelCredit channel={channel} channelHref={channelHref} />
          </p>
        ) : null}
        <WorkMediumLine
          viewCount={viewCount}
          publishedText={publishedText}
          publishedAt={publishedAt}
          className="mt-0.5 truncate text-xs tabular-nums text-[hsl(var(--muted-foreground))]"
        />
      </div>
    </article>
  );
}

type VideoCardCompactProps = {
  href: string;
  videoId?: string;
  title: string;
  channelId?: string;
  channelName?: string;
  channelHref?: string;
  channelAvatarUrl?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  isLive?: boolean;
  isUpcoming?: boolean;
  publishedText?: string;
  publishedAt?: number;
  viewCount?: number;
  recommendationReason?: RecommendationReason;
  showChannelAvatar?: boolean;
  /** `sidebar`: large while stacked, compact once beside the player (lg). */
  size?: "default" | "large" | "sidebar";
  showAddToQueue?: boolean;
};

const COMPACT_THUMB_SIZE_CLASS: Record<
  NonNullable<VideoCardCompactProps["size"]>,
  string
> = {
  default: "w-[7.25rem] sm:w-40",
  large: "w-[9.5rem] sm:w-52",
  sidebar: "w-[9.5rem] sm:w-52 lg:w-40",
};

export function VideoCardCompact({
  href,
  videoId,
  title,
  channelId,
  channelName,
  channelHref,
  channelAvatarUrl,
  thumbnailUrl,
  durationSeconds,
  isLive,
  isUpcoming,
  publishedText,
  publishedAt,
  viewCount,
  recommendationReason,
  showChannelAvatar = true,
  size = "default",
  showAddToQueue = false,
}: VideoCardCompactProps) {
  const viewsLabel = formatViews(viewCount);
  const publishedLabel = formatPublishedLabel(publishedText, publishedAt);
  const publishedAbsoluteLabel = formatPublishedAbsoluteLabel(publishedAt);
  const publishedDebugTitle = formatPublishedDebugTitle(
    publishedText,
    publishedAt,
  );
  const channel = channelName ?? "Unknown channel";
  const thumbSizeClass = COMPACT_THUMB_SIZE_CLASS[size];
  const titleClass =
    size !== "default"
      ? "ot-video-card-title m-0 text-[0.9375rem] font-semibold leading-[1.3]"
      : "ot-video-card-title m-0 text-sm font-semibold leading-[1.3]";
  const metaPadClass = showChannelAvatar ? "pl-8" : "pl-0";

  return (
    <article className="ot-video-card group py-1.5">
      <div className="flex items-start gap-3 text-left">
        <Link href={href} prefetch={false} className="block shrink-0">
          <div
            className={`ot-video-card-thumbnail relative aspect-video overflow-hidden rounded-[var(--radius-card)] bg-[hsl(var(--muted))] ${thumbSizeClass}`}
          >
            {thumbnailUrl ? (
              <VideoCardThumbnailImg
                url={thumbnailUrl}
                videoId={videoId}
                className="h-full w-full object-cover"
              />
            ) : null}
            <VideoCardDurationBadge
              durationSeconds={durationSeconds}
              isLive={isLive}
              isUpcoming={isUpcoming}
              className="bottom-1 right-1 px-1 py-px text-[10px]"
            />
            <VideoCardMarkWatchedButton
              videoId={videoId}
              channelId={channelId}
              className="absolute left-1.5 top-1.5 z-20 flex items-center gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100"
            />
          </div>
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5 pr-1">
          <div
            className={
              showChannelAvatar
                ? "relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-0.5 pr-8"
                : "relative min-w-0 pr-8"
            }
          >
            {showChannelAvatar ? (
              channelHref ? (
                <Link href={channelHref} className="mt-0.5 shrink-0">
                  <ChannelAvatarCircle
                    imageUrl={channelAvatarUrl}
                    label={channel}
                    size="sm"
                  />
                </Link>
              ) : (
                <span className="mt-0.5 shrink-0">
                  <ChannelAvatarCircle
                    imageUrl={channelAvatarUrl}
                    label={channel}
                    size="sm"
                  />
                </span>
              )
            ) : null}
            <Link href={href} prefetch={false} className="min-w-0">
              <p className={titleClass}>{title}</p>
            </Link>
            {videoId ? (
              <VideoCardActionsMenu
                videoId={videoId}
                videoTitle={title}
                channelId={channelId}
                channelName={channelName}
                className="absolute -right-1 -top-1"
              />
            ) : null}
          </div>
          <p
            className={`line-clamp-2 text-xs text-[hsl(var(--muted-foreground))] ${metaPadClass}`}
          >
            {channelHref ? (
              <Link
                href={channelHref}
                className="hover:text-[hsl(var(--foreground))] hover:underline"
              >
                {channel}
              </Link>
            ) : (
              channel
            )}
            {viewsLabel ? (
              <>
                <span className="mx-1 text-[hsl(var(--muted-foreground))]/60">
                  ·
                </span>
                <span className="tabular-nums">{viewsLabel}</span>
              </>
            ) : null}
            {publishedLabel ? (
              <>
                <span className="mx-1 text-[hsl(var(--muted-foreground))]/60">
                  ·
                </span>
                <span
                  className="tabular-nums"
                  title={
                    publishedDebugTitle ?? publishedAbsoluteLabel ?? undefined
                  }
                >
                  {publishedLabel}
                </span>
              </>
            ) : null}
          </p>
          {recommendationReason ? (
            <p
              className={`line-clamp-2 text-xs leading-snug text-[hsl(var(--muted-foreground))] ${metaPadClass}`}
            >
              {formatRecommendationReason(recommendationReason)}
            </p>
          ) : null}
          {showAddToQueue ? (
            <div className={metaPadClass}>
              <AddToQueueButton href={href} title={title} />
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
