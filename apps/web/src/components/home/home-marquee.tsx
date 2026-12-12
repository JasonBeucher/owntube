"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { formatRuntime } from "@/components/home/home-rows";
import { Badge } from "@/components/ui/badge";
import { IconChevronLeft, IconChevronRight } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoThumbnailImage } from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { WatchLaterButton } from "@/components/videos/watch-later-button";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import { cn } from "@/lib/utils";
import { formatViews } from "@/lib/video-display";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/**
 * A slide's frame: the 16:9 of a thumbnail, as wide as the page allows while
 * staying within the screen's height. Phones stack the still over the text
 * instead.
 */
const SLIDE_FRAME =
  "w-full md:aspect-video md:w-[min(100%,calc(min(760px,72svh)*16/9))]";

/** Darkens the artwork under the text, whatever the page theme. */
const SLIDE_SCRIM =
  "bg-[linear-gradient(0deg,rgb(var(--scrim)/0.94)_0%,rgb(var(--scrim)/0.72)_30%,rgb(var(--scrim)/0.18)_62%,transparent_85%)]";

function watchHref(videoId: string): string {
  return `/watch/${encodeURIComponent(videoId)}`;
}

function FeatureSlide({
  video,
  position,
  count,
  active,
  signedIn,
  recommended,
}: {
  video: UnifiedVideo;
  position: number;
  count: number;
  active: boolean;
  signedIn: boolean;
  recommended: boolean;
}) {
  const href = watchHref(video.videoId);
  const reason = video.recommendationReason
    ? formatRecommendationReason(video.recommendationReason)
    : null;
  const runtime =
    !video.isLive && video.durationSeconds && video.durationSeconds > 0
      ? formatRuntime(video.durationSeconds)
      : null;
  const byline = [video.channelName, runtime, formatViews(video.viewCount)]
    .filter(Boolean)
    .join(" · ");
  const loading = position === 0 ? "eager" : "lazy";
  const actionVideo = {
    videoId: video.videoId,
    title: video.title,
    channelId: video.channelId,
    channelName: video.channelName,
  };

  return (
    // Each slide takes the strip's width; the frame is centred in it.
    <div className="flex shrink-0 basis-full snap-start justify-center">
      {/* Always dark: the text sits on a scrim whatever the page theme. */}
      <article
        data-theme="dark"
        aria-roledescription="slide"
        aria-label={`${position + 1} of ${count}`}
        inert={!active}
        className={cn(
          "group relative isolate flex flex-col overflow-hidden rounded-panel bg-[rgb(var(--scrim))] text-fg",
          SLIDE_FRAME,
        )}
      >
        {/* On phones, a blurred copy of the still tints the text under it. */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 md:hidden">
          <VideoThumbnailImage
            videoId={video.videoId}
            url={video.thumbnailUrl}
            variant="hero"
            loading={loading}
            className="scale-110 opacity-60 blur-2xl"
          />
        </div>
        {/* The still itself, never cropped: on top on phones, filling the
          frame on wider screens. */}
        <div
          aria-hidden="true"
          className="relative aspect-video w-full md:absolute md:inset-0 md:aspect-auto md:h-full"
        >
          <VideoThumbnailImage
            videoId={video.videoId}
            url={video.thumbnailUrl}
            variant="hero"
            loading={loading}
          />
        </div>
        <div
          aria-hidden="true"
          className={cn("pointer-events-none absolute inset-0", SLIDE_SCRIM)}
        />
        {/* The whole picture opens the video; the title link carries the name. */}
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className="absolute inset-0"
        />
        {/* The quick actions of a thumbnail, in the slide's corner. */}
        {signedIn ? (
          <div className="absolute top-3 right-3 z-10 flex gap-2 md:top-4 md:right-4">
            <WatchLaterButton video={actionVideo} />
            <VideoCardMenu
              appearance="overlay"
              recommended={recommended}
              reason={reason}
              video={actionVideo}
            />
          </div>
        ) : null}

        <div className="pointer-events-none relative mt-auto flex flex-col items-center gap-2 px-5 pt-3 pb-5 text-center md:px-[8%] md:pb-[clamp(20px,2.6vw,40px)] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
          {video.isLive || byline ? (
            <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-semibold text-fg-2 [text-shadow:0_1px_5px_rgb(0_0_0/0.6)] md:text-sm">
              {video.isLive ? <Badge variant="live">Live</Badge> : null}
              {byline}
            </p>
          ) : null}
          <h2 className="line-clamp-3 max-w-[23em] font-poster text-[clamp(1.75rem,6.6vw,2.625rem)] leading-[1.02] font-bold text-balance [overflow-wrap:anywhere] [text-shadow:0_2px_18px_rgb(0_0_0/0.45)] md:line-clamp-2 md:text-[clamp(1.75rem,3.2vw,3.5rem)]">
            <Link href={href}>{video.title}</Link>
          </h2>
          {reason ? (
            <p className="text-sm text-reason md:text-md">{reason}</p>
          ) : null}
        </div>
      </article>
    </div>
  );
}

/**
 * The first picks of a feed as a carousel of large thumbnails: swipe, scroll, the
 * side arrows or the dots move between them. Only the slide in view takes
 * focus and clicks.
 */
export function HomeMarquee({
  videos,
  signedIn,
  recommended,
  label = "Featured videos",
}: {
  videos: readonly UnifiedVideo[];
  signedIn: boolean;
  /** Slides from the recommendation feed: they can be dismissed. */
  recommended: boolean;
  label?: string;
}) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const current = Math.min(active, videos.length - 1);

  function stride(strip: HTMLElement): number {
    const [first, second] = strip.children;
    if (!(first instanceof HTMLElement) || !(second instanceof HTMLElement)) {
      return strip.clientWidth;
    }
    return second.offsetLeft - first.offsetLeft;
  }

  function show(index: number) {
    const strip = stripRef.current;
    if (!strip || videos.length === 0) return;
    const target = (index + videos.length) % videos.length;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    strip.scrollTo({
      left: target * stride(strip),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  function onScroll() {
    const strip = stripRef.current;
    if (!strip) return;
    const index = Math.round(strip.scrollLeft / stride(strip));
    setActive(Math.min(videos.length - 1, Math.max(0, index)));
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className="relative"
    >
      <div
        ref={stripRef}
        onScroll={onScroll}
        className="gutter gutter-scroll no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain"
      >
        {videos.map((video, index) => (
          <FeatureSlide
            key={video.videoId}
            video={video}
            position={index}
            count={videos.length}
            active={index === current}
            signedIn={signedIn}
            recommended={recommended}
          />
        ))}
      </div>
      {videos.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous featured video"
            onClick={() => show(current - 1)}
            className="absolute top-0 bottom-10 left-0 hidden w-12 place-items-center text-fg-2 hover:bg-raised/40 hover:text-fg lg:grid"
          >
            <IconChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Next featured video"
            onClick={() => show(current + 1)}
            className="absolute top-0 right-0 bottom-10 hidden w-12 place-items-center text-fg-2 hover:bg-raised/40 hover:text-fg lg:grid"
          >
            <IconChevronRight />
          </button>
          <div className="flex h-10 items-center justify-center">
            {videos.map((video, index) => (
              <button
                key={video.videoId}
                type="button"
                aria-label={`Show featured video ${index + 1}: ${video.title}`}
                aria-current={index === current ? "true" : undefined}
                onClick={() => show(index)}
                className="grid h-8 min-w-4 place-items-center"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "block h-1.5 rounded-full transition-all",
                    index === current ? "w-5 bg-fg" : "w-1.5 bg-muted/50",
                  )}
                />
              </button>
            ))}
          </div>
        </>
      ) : (
        <div aria-hidden="true" className="h-5" />
      )}
    </section>
  );
}

export function HomeMarqueeSkeleton() {
  return (
    <div aria-hidden="true" className="gutter flex justify-center pb-10">
      <Skeleton className={cn("aspect-[10/11] rounded-panel", SLIDE_FRAME)} />
    </div>
  );
}
