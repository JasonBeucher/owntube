"use client";

import Link from "next/link";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { formatRuntime } from "@/components/home/home-rows";
import {
  loopWindow,
  nearestLoopPosition,
  swipeStep,
  wrapIndex,
} from "@/components/home/marquee-loop";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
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
 * A slide's width (`--slide-w`) and the distance between two slides
 * (`--stride`), set on a container (`@container`) so that `cqw` is the
 * carousel's width. Phones leave a sliver of the previous and next slides on
 * the edges, a hint to swipe. Wider screens give the slide the 16:9 of a
 * thumbnail, as wide as the screen's height allows and never more than 84% of
 * the carousel, so the previous and next slides show on both sides.
 */
const SLIDE_SIZE =
  "[--slide-w:calc(100cqw_-_4rem)] sm:[--slide-w:calc(100cqw_-_7rem)] md:[--slide-w:min(84cqw,calc(min(760px,72svh)*16/9))] [--stride:calc(var(--slide-w)_+_1rem)]";

/** Darkens the artwork under the text, whatever the page theme. */
const SLIDE_SCRIM =
  "bg-[linear-gradient(0deg,rgb(var(--scrim)/0.94)_0%,rgb(var(--scrim)/0.72)_30%,rgb(var(--scrim)/0.18)_62%,transparent_85%)]";

/**
 * A round frosted arrow in the middle of a side space, level with the middle
 * of the slide (the dots take the last 2.5rem of the carousel).
 */
const SIDE_ARROW =
  "absolute top-[calc((100%_-_2.5rem)/2)] z-10 hidden -translate-y-1/2 shadow-float transition-[background-color,scale] hover:scale-105 active:scale-95 md:inline-flex lg:size-14 lg:[&_svg]:size-6 [&_svg]:transition-transform";

/** Time for the strip to come to rest after its last move. */
const SETTLE_MS = 700;

/** Quiet time that ends a trackpad swipe, momentum included. */
const WHEEL_IDLE_MS = 180;

type SlidePlace = "before" | "middle" | "after";

function slidePlace(slot: number, position: number): SlidePlace {
  if (slot === position) return "middle";
  return slot < position ? "before" : "after";
}

function watchHref(videoId: string): string {
  return `/watch/${encodeURIComponent(videoId)}`;
}

function FeatureSlide({
  video,
  index,
  count,
  slot,
  place,
  signedIn,
  recommended,
  onSelect,
}: {
  video: UnifiedVideo;
  /** The video's index in the feed. */
  index: number;
  count: number;
  /** The slide's place on the endless strip. */
  slot: number;
  /** Where the slide sits from the middle one, the only one that takes focus
   *  and clicks. */
  place: SlidePlace;
  signedIn: boolean;
  recommended: boolean;
  /** Brings a side slide to the middle. */
  onSelect: () => void;
}) {
  const href = watchHref(video.videoId);
  // Why the video was picked shows in its menu only, to keep the slide light.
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
  // The first still loads ahead of the others. They decode with the frame
  // that shows them, so a slide made on the fly never shows up empty.
  const fetchPriority = slot === 0 ? "high" : "low";
  const actionVideo = {
    videoId: video.videoId,
    title: video.title,
    channelId: video.channelId,
    channelName: video.channelName,
    durationSeconds: video.durationSeconds,
  };

  return (
    <div
      aria-hidden={selected ? undefined : true}
      style={{ "--slot": slot } as CSSProperties}
      // Every slide sits in the strip's one grid cell, moved to its slot by
      // `translate`, which unlike `transform` is not shrunk by `scale`. Side
      // slides are smaller and dimmed, shrinking towards the middle one so
      // they stay close to it.
      className={cn(
        "relative flex w-[var(--slide-w)] justify-self-center transition-[opacity,scale] duration-300 [grid-area:1/1] [translate:calc(var(--slot)_*_var(--stride))]",
        !selected && "scale-90 opacity-45 md:scale-[0.86] md:hover:opacity-70",
        place === "before" && "origin-right",
        place === "after" && "origin-left",
      )}
    >
      {/* Always dark: the text sits on a scrim whatever the page theme. */}
      <article
        data-theme="dark"
        aria-roledescription="slide"
        aria-label={`${index + 1} of ${count}`}
        inert={!selected}
        className="group relative isolate flex w-full flex-col overflow-hidden rounded-panel bg-[rgb(var(--scrim))] text-fg md:aspect-video"
      >
        {/* On phones, a blurred copy of the still tints the text under it,
            which keeps the still itself clear. */}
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
          className={cn(
            "pointer-events-none absolute inset-0 hidden md:block",
            SLIDE_SCRIM,
          )}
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

        {/* Slides share the tallest one's height: on phones the text is
            centred in the room under the still. */}
        <div className="pointer-events-none relative flex flex-1 flex-col items-center justify-center gap-1.5 px-4 py-3.5 text-center md:mt-auto md:flex-none md:gap-2 md:px-[8%] md:pt-3 md:pb-[clamp(20px,2.6vw,40px)] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
          {video.isLive || byline ? (
            <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-semibold text-fg-2 [text-shadow:0_1px_5px_rgb(0_0_0/0.6)] md:text-sm">
              {video.isLive ? <Badge variant="live">Live</Badge> : null}
              {byline}
            </p>
          ) : null}
          <h2 className="line-clamp-2 max-w-[23em] font-poster text-[clamp(1.5rem,6.4vw,2.625rem)] leading-[1.02] font-bold text-balance [overflow-wrap:anywhere] [text-shadow:0_2px_18px_rgb(0_0_0/0.45)] md:text-[clamp(1.75rem,3.2vw,3.5rem)]">
            <Link href={href}>{video.title}</Link>
          </h2>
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
 * The first picks of a feed as an endless carousel of large thumbnails, the
 * previous and next ones showing on the sides. The arrows, the side slides,
 * the dots, a swipe or a trackpad gesture move it, as often and as quickly
 * as wanted. Only the slide in the middle takes focus and clicks.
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
  const count = videos.length;
  const looping = count > 1;
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    distance: number;
    horizontal: boolean | null;
  } | null>(null);
  const swiped = useRef(false);
  const [position, setPosition] = useState(0);
  const [settled, setSettled] = useState(0);
  const current = count > 0 ? wrapIndex(position, count) : 0;
  const { first, last } = loopWindow(settled, position, count);

  // Once the strip has caught up, the slots it left behind are dropped.
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(position), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [position]);

  // A horizontal trackpad gesture moves one slide, and is kept from turning
  // into the browser's back or forward swipe.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !looping) return;
    let travelled = 0;
    let used = false;
    let idleTimer: number | undefined;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        travelled = 0;
        used = false;
      }, WHEEL_IDLE_MS);
      if (used) return;
      travelled += event.deltaX;
      const step = swipeStep(-travelled, viewport.clientWidth);
      if (step === 0) return;
      used = true;
      setPosition((value) => value + step);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      viewport.removeEventListener("wheel", onWheel);
      window.clearTimeout(idleTimer);
    };
  }, [looping]);

  function move(step: number) {
    setPosition((value) => value + step);
  }

  function dragTo(distance: number) {
    const track = trackRef.current;
    if (!track) return;
    track.toggleAttribute("data-dragging", distance !== 0);
    track.style.setProperty("--drag", `${distance}px`);
  }

  // Touch and pen swipes follow the finger, then settle on a slide; mouse
  // users click instead, which keeps the slide's links working.
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    swiped.current = false;
    if (!looping || event.pointerType === "mouse") return;
    swipe.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      distance: 0,
      horizontal: null,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = swipe.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (gesture.horizontal === null && Math.hypot(dx, dy) > 8) {
      gesture.horizontal = Math.abs(dx) > Math.abs(dy);
    }
    if (!gesture.horizontal) return;
    swiped.current = true;
    gesture.distance = dx;
    dragTo(dx);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const gesture = swipe.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    swipe.current = null;
    dragTo(0);
    const step = swipeStep(
      gesture.distance,
      viewportRef.current?.clientWidth ?? 0,
    );
    if (step !== 0) move(step);
  }

  // A swipe that ends on a link does not open it.
  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!swiped.current) return;
    swiped.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  const slots: number[] = [];
  for (let slot = first; slot <= last; slot += 1) slots.push(slot);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className={cn("@container relative", SLIDE_SIZE)}
    >
      <div
        ref={viewportRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
        className="touch-pan-y overflow-hidden"
      >
        <div
          ref={trackRef}
          style={{ "--position": position } as CSSProperties}
          className="grid transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] [transform:translateX(calc(var(--drag,0px)_-_var(--position)_*_var(--stride)))] motion-reduce:transition-none data-dragging:transition-none"
        >
          {slots.map((slot) => {
            const index = wrapIndex(slot, Math.max(count, 1));
            const video = videos[index];
            if (!video) return null;
            return (
              <FeatureSlide
                key={slot}
                video={video}
                index={index}
                count={count}
                slot={slot}
                place={slidePlace(slot, position)}
                signedIn={signedIn}
                recommended={recommended}
                onSelect={() => setPosition(slot)}
              />
            );
          })}
        </div>
      </div>
      {looping ? (
        <>
          <IconButton
            label="Previous featured video"
            variant="overlay"
            onClick={() => move(-1)}
            className={cn(
              SIDE_ARROW,
              "left-[calc((100cqw_-_var(--slide-w))/4)] -translate-x-1/2 hover:[&_svg]:-translate-x-0.5",
            )}
          >
            <IconChevronLeft />
          </IconButton>
          <IconButton
            label="Next featured video"
            variant="overlay"
            onClick={() => move(1)}
            className={cn(
              SIDE_ARROW,
              "right-[calc((100cqw_-_var(--slide-w))/4)] translate-x-1/2 hover:[&_svg]:translate-x-0.5",
            )}
          >
            <IconChevronRight />
          </IconButton>
          <div className="flex h-10 items-center justify-center">
            {videos.map((video, index) => (
              <button
                key={video.videoId}
                type="button"
                aria-label={`Show featured video ${index + 1}: ${video.title}`}
                aria-current={index === current ? "true" : undefined}
                onClick={() =>
                  setPosition((value) =>
                    nearestLoopPosition(value, index, count),
                  )
                }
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
    <div aria-hidden="true" className={cn("@container pb-10", SLIDE_SIZE)}>
      <Skeleton className="mx-auto aspect-[10/9] w-[var(--slide-w)] rounded-panel md:aspect-video" />
    </div>
  );
}
