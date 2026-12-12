"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { formatRuntime } from "@/components/home/home-rows";
import {
  buildLoopTrack,
  loopedScrollLeft,
} from "@/components/home/marquee-loop";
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
 * On wider screens a slide has the 16:9 of a thumbnail, as wide as the screen's
 * height allows and never more than 84% of the carousel, so the previous and
 * next slides show on both sides. Set on a container (`@container`): `cqw` is
 * the carousel's width. Phones show one slide at a time.
 */
const SLIDE_WIDTH = "md:[--slide-w:min(84cqw,calc(min(760px,72svh)*16/9))]";

/** Darkens the artwork under the text, whatever the page theme. */
const SLIDE_SCRIM =
  "bg-[linear-gradient(0deg,rgb(var(--scrim)/0.94)_0%,rgb(var(--scrim)/0.72)_30%,rgb(var(--scrim)/0.18)_62%,transparent_85%)]";

/** Quiet time after the last scroll event before the loop wraps around. */
const SETTLE_MS = 140;

/** Distance between two slides of the strip. */
function stride(strip: HTMLElement): number {
  const [first, second] = strip.children;
  if (!(first instanceof HTMLElement) || !(second instanceof HTMLElement)) {
    return strip.clientWidth;
  }
  return second.offsetLeft - first.offsetLeft;
}

function watchHref(videoId: string): string {
  return `/watch/${encodeURIComponent(videoId)}`;
}

type SlidePlace = "before" | "middle" | "after";

function slidePlace(index: number, selected: number): SlidePlace {
  if (index === selected) return "middle";
  return index < selected ? "before" : "after";
}

function FeatureSlide({
  video,
  position,
  count,
  place,
  copy,
  signedIn,
  recommended,
  onSelect,
}: {
  video: UnifiedVideo;
  position: number;
  count: number;
  /** Where the slide sits from the middle one, the only one that takes focus
   *  and clicks. */
  place: SlidePlace;
  /** A loop copy, hidden from assistive technologies. */
  copy: boolean;
  signedIn: boolean;
  recommended: boolean;
  /** Brings a side slide to the middle. */
  onSelect: () => void;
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
  const selected = place === "middle";
  // Every still loads with the page, the first one ahead of the others: the
  // carousel tops the page, and a loop copy must already show its picture
  // when it comes into view rather than start loading it there. They decode
  // with the frame that shows them: the loop's jump lands on a slide that has
  // long been out of view, which async decoding would paint empty at first.
  const fetchPriority = position === 0 && !copy ? "high" : "low";
  const actionVideo = {
    videoId: video.videoId,
    title: video.title,
    channelId: video.channelId,
    channelName: video.channelName,
  };

  return (
    <div
      aria-hidden={copy || undefined}
      // Side slides are smaller and dimmed, shrinking towards the middle one
      // so they stay close to it.
      className={cn(
        "relative shrink-0 basis-full snap-start transition-[opacity,scale] duration-300 md:w-[var(--slide-w)] md:basis-auto md:snap-center",
        !selected && "md:scale-[0.86] md:opacity-45 md:hover:opacity-70",
        place === "before" && "origin-right",
        place === "after" && "origin-left",
      )}
    >
      {/* Always dark: the text sits on a scrim whatever the page theme. */}
      <article
        data-theme="dark"
        aria-roledescription={copy ? undefined : "slide"}
        aria-label={copy ? undefined : `${position + 1} of ${count}`}
        inert={!selected || copy}
        className="group relative isolate flex w-full flex-col overflow-hidden rounded-panel bg-[rgb(var(--scrim))] text-fg md:aspect-video"
      >
        {/* On phones, a blurred copy of the still tints the text under it. */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 md:hidden">
          <VideoThumbnailImage
            videoId={video.videoId}
            url={video.thumbnailUrl}
            variant="hero"
            loading="eager"
            fetchPriority={fetchPriority}
            decoding="sync"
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
            loading="eager"
            fetchPriority={fetchPriority}
            decoding="sync"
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
      {/* A side slide is a preview: a click brings it to the middle. The
          arrows and the dots do the same from the keyboard. */}
      {selected ? null : (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={onSelect}
          className="absolute inset-0 z-20 cursor-pointer rounded-panel"
        />
      )}
    </div>
  );
}

/**
 * The first picks of a feed as a looping carousel of large thumbnails, the
 * previous and next ones showing on the sides: swipe, scroll, the side
 * slides, the arrows or the dots move between them. Only the slide in the
 * middle takes focus and clicks.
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
  const settleTimer = useRef<number | null>(null);
  const track = buildLoopTrack(videos, (video) => video.videoId);
  const startIndex = track.findIndex((slide) => !slide.copy);
  const [selectedIndex, setSelectedIndex] = useState(startIndex);
  const selected = Math.min(Math.max(selectedIndex, 0), track.length - 1);
  const current = track[selected]?.position ?? 0;

  // Opens on the first original, past the copy that precedes it.
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (strip && startIndex > 0) strip.scrollLeft = startIndex * stride(strip);
  }, [startIndex]);

  useEffect(
    () => () => {
      if (settleTimer.current !== null)
        window.clearTimeout(settleTimer.current);
    },
    [],
  );

  function show(trackIndex: number) {
    const strip = stripRef.current;
    if (!strip || track.length === 0) return;
    const target = Math.min(Math.max(trackIndex, 0), track.length - 1);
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
    const step = stride(strip);
    setSelectedIndex(Math.round(strip.scrollLeft / step));
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const settledStep = stride(strip);
      const wrapped = loopedScrollLeft(
        strip.scrollLeft,
        settledStep,
        videos.length,
      );
      if (wrapped === null) return;
      // The original takes the copy's place at once: its size and dimming
      // switch without their transitions.
      strip.setAttribute("data-jumping", "");
      flushSync(() => setSelectedIndex(Math.round(wrapped / settledStep)));
      strip.scrollLeft = wrapped;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => strip.removeAttribute("data-jumping")),
      );
    }, SETTLE_MS);
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className={cn("@container relative", SLIDE_WIDTH)}
    >
      <div
        ref={stripRef}
        onScroll={onScroll}
        className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain max-md:gutter max-md:gutter-scroll md:px-[calc((100cqw-var(--slide-w))/2)] [&[data-jumping]>*]:transition-none"
      >
        {track.map((slide, index) => (
          <FeatureSlide
            key={slide.key}
            video={slide.item}
            position={slide.position}
            count={videos.length}
            place={slidePlace(index, selected)}
            copy={slide.copy}
            signedIn={signedIn}
            recommended={recommended}
            onSelect={() => show(index)}
          />
        ))}
      </div>
      {videos.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous featured video"
            onClick={() => show(selected - 1)}
            className="absolute top-0 bottom-10 left-0 hidden w-12 place-items-center text-fg-2 hover:bg-raised/40 hover:text-fg lg:grid"
          >
            <IconChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Next featured video"
            onClick={() => show(selected + 1)}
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
                onClick={() => show(index + startIndex)}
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
    <div
      aria-hidden="true"
      className={cn("@container pb-10 max-md:gutter", SLIDE_WIDTH)}
    >
      <Skeleton className="mx-auto aspect-[10/11] w-full rounded-panel md:aspect-video md:w-[var(--slide-w)]" />
    </div>
  );
}
