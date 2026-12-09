import Link from "next/link";
import type { ReactNode } from "react";
import { PixelSky } from "@/components/shell/pixel-sky";
import { VideoCardDurationBadge } from "@/components/videos/video-card-duration-badge";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import { cn } from "@/lib/utils";
import { formatPublishedLabel, formatViews } from "@/lib/video-display";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/**
 * - window: label beside a sky window holding the video.
 * - stacked: sky window above the label (narrow columns).
 * - panorama: full-bleed sky band, video centered, label panel overlapping it.
 * - panel: label and video on a solid panel (the sky is already behind the page).
 * - theater: full-bleed sky with a very large video and a one-line title bar.
 */
export type HomeHeroVariant =
  | "window"
  | "stacked"
  | "panorama"
  | "panel"
  | "theater";

type HomeHeroProps = {
  video: UnifiedVideo;
  variant?: HomeHeroVariant;
};

function watchHref(video: UnifiedVideo) {
  return `/watch/${encodeURIComponent(video.videoId)}`;
}

function HeroThumb({
  video,
  className,
}: {
  video: UnifiedVideo;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "ot-video-card-thumbnail ot-hero-thumbnail relative aspect-video overflow-hidden bg-[hsl(var(--plate))]",
        className,
      )}
    >
      {video.thumbnailUrl ? (
        <VideoThumbnailImg
          url={video.thumbnailUrl}
          videoId={video.videoId}
          variant="hero"
          className="h-full w-full object-cover"
          loading="eager"
        />
      ) : null}
      <VideoCardDurationBadge
        durationSeconds={video.durationSeconds}
        isLive={video.isLive}
        isUpcoming={video.isUpcoming}
        className="bottom-3 right-3 px-2 py-0.5 text-xs"
      />
    </div>
  );
}

/** Decorative duplicate link to the video: the title and Play stay the accessible links. */
function ThumbLink({
  video,
  className,
  children,
}: {
  video: UnifiedVideo;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={watchHref(video)}
      prefetch={false}
      tabIndex={-1}
      aria-hidden
      className={cn("ot-video-card group block", className)}
    >
      {children}
    </Link>
  );
}

function HeroLabel({
  video,
  centered = false,
  className,
}: {
  video: UnifiedVideo;
  centered?: boolean;
  className?: string;
}) {
  const href = watchHref(video);
  const channel = video.channelName ?? "Unknown channel";
  const medium = [
    formatViews(video.viewCount),
    formatPublishedLabel(video.publishedText, video.publishedAt),
  ].filter(Boolean);

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col",
        centered && "items-center text-center",
        className,
      )}
    >
      <p className="flex items-center gap-2.5 font-pixel text-sm uppercase tracking-wider">
        Now showing
      </p>
      <h2
        id="now-showing-title"
        className="mt-4 line-clamp-4 text-balance text-[clamp(1.875rem,3vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.035em]"
      >
        <Link
          href={href}
          prefetch={false}
          className="hover:text-[hsl(var(--primary))]"
        >
          {video.title}
        </Link>
      </h2>
      <p className="mt-5 max-w-full truncate text-sm font-medium">
        {video.channelId ? (
          <Link
            href={`/channel/${encodeURIComponent(video.channelId)}`}
            className="hover:underline hover:underline-offset-2"
          >
            {channel}
          </Link>
        ) : (
          channel
        )}
      </p>
      {medium.length > 0 ? (
        <p className="mt-0.5 text-xs tabular-nums text-[hsl(var(--muted-foreground))]">
          {medium.join(" · ")}
        </p>
      ) : null}
      {video.recommendationReason ? (
        <p className="mt-4 flex items-baseline gap-2 text-xs leading-snug text-[hsl(var(--muted-foreground))]">
          {formatRecommendationReason(video.recommendationReason)}
        </p>
      ) : null}
      <div className="mt-7">
        <PlayButton href={href} />
      </div>
    </div>
  );
}

function PlayButton({ href }: { href: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="inline-flex h-12 shrink-0 items-center gap-3 bg-[hsl(var(--foreground))] px-6 text-sm font-semibold text-[hsl(var(--background))] transition-colors hover:bg-[hsl(var(--primary))] hover:text-[hsl(var(--primary-foreground))]"
    >
      <svg
        width="12"
        height="14"
        viewBox="0 0 6 7"
        shapeRendering="crispEdges"
        aria-hidden
      >
        <title>Play</title>
        <path d="M0 0h2v1h2v1h2v3h-2v1h-2v1h-2z" fill="currentColor" />
      </svg>
      Play
    </Link>
  );
}

/** Theater: the title, channel and Play on a single bar under the video. */
function HeroBar({ video }: { video: UnifiedVideo }) {
  const href = watchHref(video);
  const meta = [
    video.channelName,
    formatViews(video.viewCount),
    formatPublishedLabel(video.publishedText, video.publishedAt),
  ].filter(Boolean);
  return (
    <div className="ot-panel mt-6 flex flex-wrap items-center gap-x-8 gap-y-4 px-5 py-4 sm:px-7">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2.5 font-pixel text-xs uppercase tracking-wider">
          Now showing
        </p>
        <h2
          id="now-showing-title"
          className="mt-2 line-clamp-2 text-xl font-bold leading-tight tracking-[-0.02em] sm:text-2xl"
        >
          <Link
            href={href}
            prefetch={false}
            className="hover:text-[hsl(var(--primary))]"
          >
            {video.title}
          </Link>
        </h2>
        {meta.length > 0 ? (
          <p className="mt-1 truncate text-xs text-[hsl(var(--muted-foreground))]">
            {meta.join(" · ")}
          </p>
        ) : null}
      </div>
      <PlayButton href={href} />
    </div>
  );
}

export function HomeHero({ video, variant = "window" }: HomeHeroProps) {
  if (variant === "theater") {
    return (
      <section
        aria-labelledby="now-showing-title"
        className="ot-bleed ot-bleed-top ot-sky-block px-[var(--page-gutter)] py-[clamp(28px,6vh,72px)]"
      >
        <PixelSky />
        <div className="mx-auto max-w-[1200px]">
          <ThumbLink video={video}>
            <HeroThumb video={video} />
          </ThumbLink>
          <HeroBar video={video} />
        </div>
      </section>
    );
  }

  if (variant === "panorama") {
    return (
      <section
        aria-labelledby="now-showing-title"
        className="ot-bleed ot-bleed-top"
      >
        <ThumbLink
          video={video}
          className="ot-sky-block px-[var(--page-gutter)] pt-[clamp(48px,9vh,112px)] pb-[clamp(88px,14vh,160px)]"
        >
          <PixelSky />
          <HeroThumb video={video} className="mx-auto max-w-[780px]" />
        </ThumbLink>
        <div className="px-[var(--page-gutter)]">
          <HeroLabel
            video={video}
            centered
            className="ot-panel relative mx-auto -mt-[clamp(56px,9vh,112px)] max-w-3xl px-6 py-8 sm:px-12"
          />
        </div>
      </section>
    );
  }

  if (variant === "panel") {
    return (
      <section
        aria-labelledby="now-showing-title"
        className="ot-panel grid gap-7 p-5 sm:p-8 lg:grid-cols-[minmax(280px,1fr)_minmax(0,1.6fr)] lg:gap-10"
      >
        <HeroLabel
          video={video}
          className="order-last justify-end lg:order-first"
        />
        <ThumbLink video={video}>
          <HeroThumb video={video} />
        </ThumbLink>
      </section>
    );
  }

  if (variant === "stacked") {
    return (
      <section
        aria-labelledby="now-showing-title"
        className="flex flex-col gap-7"
      >
        <ThumbLink
          video={video}
          className="ot-sky-block pt-[11%] pr-[16%] pb-[5%] pl-[5%]"
        >
          <PixelSky />
          <HeroThumb video={video} />
        </ThumbLink>
        <HeroLabel video={video} />
      </section>
    );
  }

  return (
    <section
      aria-labelledby="now-showing-title"
      className="grid gap-7 lg:grid-cols-[minmax(300px,1fr)_minmax(0,1.7fr)] lg:gap-12"
    >
      <HeroLabel
        video={video}
        className="order-last justify-end lg:order-first"
      />
      <ThumbLink
        video={video}
        className="ot-sky-block pt-[17%] pr-[21%] pb-[6%] pl-[6%]"
      >
        <PixelSky />
        <HeroThumb video={video} />
      </ThumbLink>
    </section>
  );
}
