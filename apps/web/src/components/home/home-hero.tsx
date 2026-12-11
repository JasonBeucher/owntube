"use client";

import Link from "next/link";
import { formatRuntime } from "@/components/home/home-rows";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { IconCheck, IconPlay, IconPlus } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoThumbnailImage } from "@/components/ui/video-card";
import { useVideoCardActions } from "@/components/videos/use-video-card-actions";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import { cn } from "@/lib/utils";
import { formatPublishedLabel, formatViews } from "@/lib/video-display";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Hero height on wide screens; the first row tucks under its bottom edge. */
const HERO_FRAME =
  "md:h-[min(760px,86svh)] md:min-h-[600px] md:pb-[clamp(140px,20svh,200px)]";

/**
 * Darkens the artwork under the text: from the bottom on phones, from the
 * left on wider screens. The scrim is dark in both themes.
 */
const HERO_SCRIM =
  "bg-[linear-gradient(0deg,rgb(var(--scrim))_10%,rgb(var(--scrim)/0.7)_55%,rgb(var(--scrim)/0.45))] md:bg-[linear-gradient(90deg,rgb(var(--scrim)/0.96)_0%,rgb(var(--scrim)/0.82)_30%,rgb(var(--scrim)/0)_62%)]";

function WatchLaterButton({ video }: { video: UnifiedVideo }) {
  const actions = useVideoCardActions(
    {
      videoId: video.videoId,
      title: video.title,
      channelId: video.channelId,
      channelName: video.channelName,
    },
    { loadState: true },
  );
  const label = actions.saved ? "Saved" : "Watch later";
  const icon = actions.saved ? <IconCheck /> : <IconPlus />;
  return (
    <>
      <Button
        variant="glass"
        size="lg"
        aria-pressed={actions.saved}
        disabled={actions.pending}
        onClick={() => void actions.toggleWatchLater()}
        className="hidden h-[52px] md:inline-flex"
      >
        {icon}
        {label}
      </Button>
      <IconButton
        label={
          actions.saved ? "Remove from Watch later" : "Save to Watch later"
        }
        variant="glass"
        size="lg"
        shape="square"
        aria-pressed={actions.saved}
        disabled={actions.pending}
        onClick={() => void actions.toggleWatchLater()}
        className="md:hidden"
      >
        {icon}
      </IconButton>
    </>
  );
}

/**
 * The featured recommendation as a billboard: the artwork bleeds under the
 * header on the right, the title and actions sit over a scrim on the left.
 * Phones get the still as a framed picture over a blurred copy of itself.
 */
export function HomeHero({
  video,
  signedIn,
  recommended,
}: {
  video: UnifiedVideo;
  signedIn: boolean;
  recommended: boolean;
}) {
  const href = `/watch/${encodeURIComponent(video.videoId)}`;
  const reason = video.recommendationReason
    ? formatRecommendationReason(video.recommendationReason)
    : null;
  const runtime =
    !video.isLive && video.durationSeconds && video.durationSeconds > 0
      ? formatRuntime(video.durationSeconds)
      : null;
  const meta = [
    runtime,
    formatPublishedLabel(video.publishedText, video.publishedAt),
    formatViews(video.viewCount),
  ].filter(Boolean);

  return (
    <section
      aria-labelledby="home-hero-title"
      className={cn(
        "relative isolate overflow-hidden bg-[rgb(var(--scrim))]",
        HERO_FRAME,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-20 overflow-hidden md:left-[24%] md:[mask-image:linear-gradient(90deg,transparent,black_28%)]"
      >
        <VideoThumbnailImage
          videoId={video.videoId}
          url={video.thumbnailUrl}
          variant="hero"
          loading="eager"
          className="scale-125 opacity-60 blur-2xl md:scale-100 md:opacity-100 md:blur-none"
        />
      </div>
      <div
        aria-hidden="true"
        className={cn("absolute inset-0 -z-10", HERO_SCRIM)}
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 hidden h-[26%] bg-gradient-to-t from-bg to-transparent md:block"
      />

      {/* Always dark: the copy sits on the scrim whatever the page theme. */}
      <div
        data-theme="dark"
        className="gutter flex flex-col gap-3.5 pt-[72px] pb-7 text-fg md:h-full md:max-w-[min(760px,62%)] md:justify-end md:gap-[18px] md:pt-[104px] md:pb-0"
      >
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className="relative mb-1.5 block aspect-video overflow-hidden rounded-panel bg-raised shadow-float md:hidden"
        >
          <VideoThumbnailImage
            videoId={video.videoId}
            url={video.thumbnailUrl}
            variant="hero"
            loading="eager"
          />
        </Link>
        {video.channelName ? (
          video.channelId ? (
            <Link
              href={`/channel/${encodeURIComponent(video.channelId)}`}
              className="w-fit text-xs font-bold tracking-[0.14em] text-fg-2 uppercase hover:text-fg md:text-sm"
            >
              {video.channelName}
            </Link>
          ) : (
            <span className="text-xs font-bold tracking-[0.14em] text-fg-2 uppercase md:text-sm">
              {video.channelName}
            </span>
          )
        ) : null}
        <h2
          id="home-hero-title"
          className="line-clamp-3 font-display text-[1.875rem] leading-none font-extrabold tracking-[-0.02em] text-balance md:text-[clamp(2.75rem,4.4vw,4rem)] md:leading-[0.98] md:tracking-[-0.03em]"
        >
          <Link href={href}>{video.title}</Link>
        </h2>
        {video.isLive || meta.length > 0 ? (
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-fg-2 md:text-md">
            {video.isLive ? <Badge variant="live">Live</Badge> : null}
            {meta.join(" · ")}
          </p>
        ) : null}
        {reason ? (
          <p className="text-sm text-reason md:text-md">{reason}</p>
        ) : null}
        <div className="mt-1.5 flex gap-2.5 md:mt-2.5 md:gap-3">
          <Button
            asChild
            variant="primary"
            size="lg"
            className="h-[46px] flex-1 md:h-[52px] md:flex-none md:px-7"
          >
            <Link href={href}>
              <IconPlay size={18} />
              Play
            </Link>
          </Button>
          {signedIn ? (
            <>
              <WatchLaterButton video={video} />
              <VideoCardMenu
                appearance="hero"
                recommended={recommended}
                reason={reason}
                video={{
                  videoId: video.videoId,
                  title: video.title,
                  channelId: video.channelId,
                  channelName: video.channelName,
                }}
              />
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** The hero's footprint while the feed loads. */
export function HomeHeroSkeleton() {
  return (
    <section
      aria-label="Loading featured video"
      aria-busy="true"
      className={cn(
        "relative isolate overflow-hidden bg-surface md:bg-transparent",
        HERO_FRAME,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 hidden md:left-[24%] md:block"
      >
        <Skeleton className="size-full rounded-none" />
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 hidden h-[26%] bg-gradient-to-t from-bg to-transparent md:block"
      />
      <div className="gutter flex flex-col gap-3.5 pt-[72px] pb-7 md:h-full md:max-w-[min(760px,62%)] md:justify-end md:gap-[18px] md:pt-[104px] md:pb-0">
        <Skeleton className="aspect-video rounded-panel md:hidden" />
        <Skeleton className="h-4 w-36 rounded-badge" />
        <Skeleton className="h-9 w-full rounded-badge md:h-14" />
        <Skeleton className="h-9 w-2/3 rounded-badge md:h-14" />
        <Skeleton className="h-4 w-48 rounded-badge" />
        <div className="mt-1.5 flex gap-3">
          <Skeleton className="h-[46px] flex-1 md:h-[52px] md:w-32 md:flex-none" />
          <Skeleton className="h-[46px] w-[46px] md:h-[52px] md:w-40" />
        </div>
      </div>
    </section>
  );
}
