"use client";

import Link from "next/link";
import { type CSSProperties, type MouseEvent, useState } from "react";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/video-display";
import { applyVideoThumbnailImgError } from "@/lib/video-thumbnail-url";
import {
  AUTOPLAY_COUNTDOWN_SECONDS,
  endScreen,
} from "@/player/core/autoplay-next";
import type { QueueItem } from "@/player/core/watch-queue";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { useSignedIn } from "@/player/react/player-context";
import { useWatchQueue } from "@/player/react/watch-queue";
import { GlyphPlay, GlyphReplay } from "@/player/ui/player-glyphs";
import type { PlaybackPlan } from "@/server/playback/plan.types";
import { trpc } from "@/trpc/react";

const RING_RADIUS = 46;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function thumbnailFor(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

/** A plain click, as opposed to one that opens a new tab or window. */
function isPlainClick(event: MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function DurationBadge({ seconds }: { seconds: number | null | undefined }) {
  const label = formatDuration(seconds ?? undefined);
  if (!label) return null;
  return (
    <span className="absolute right-1.5 bottom-1.5 rounded-badge bg-[rgb(var(--scrim)/0.8)] px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
      {label}
    </span>
  );
}

/**
 * The countdown drawn as a ring that closes around the play button; when
 * it closes, the next video starts. A ring hidden by the layout never runs,
 * so only the visible one can start the video.
 */
function CountdownRing({
  onDone,
  className,
}: {
  onDone: () => void;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn("absolute inset-0 size-full -rotate-90", className)}
    >
      <circle
        cx="50"
        cy="50"
        r={RING_RADIUS}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="5"
      />
      <circle
        cx="50"
        cy="50"
        r={RING_RADIUS}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        className="animate-countdown-ring"
        style={
          {
            "--ring-length": RING_LENGTH,
            animationDuration: `${AUTOPLAY_COUNTDOWN_SECONDS}s`,
          } as CSSProperties
        }
        onAnimationEnd={onDone}
      />
    </svg>
  );
}

function UpNext({
  next,
  onPlay,
  onStay,
  counting,
}: {
  next: QueueItem;
  onPlay: () => void;
  onStay: () => void;
  counting: boolean;
}) {
  const meta = [
    next.channelName,
    formatDuration(next.durationSeconds ?? undefined),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex min-w-0 items-center gap-[4cqw]">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onPlay}
        className="group relative hidden aspect-video w-[40cqw] shrink-0 overflow-hidden rounded-panel bg-white/6 shadow-float ring-1 ring-white/10 @3xl:block"
      >
        {/* biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain. */}
        <img
          src={thumbnailFor(next.videoId)}
          alt=""
          onError={(event) => applyVideoThumbnailImgError(event.currentTarget)}
          className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        <span className="absolute inset-0 bg-[rgb(var(--scrim)/0.3)]" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="relative grid size-[clamp(64px,7.5cqw,92px)] place-items-center rounded-full bg-[rgb(var(--scrim)/0.62)] text-white transition-transform duration-200 ease-out group-hover:scale-105">
            {counting ? (
              <CountdownRing onDone={onPlay} className="hidden @3xl:block" />
            ) : null}
            <GlyphPlay className="size-[42%] translate-x-[6%]" />
          </span>
        </span>
        <DurationBadge seconds={next.durationSeconds} />
      </button>
      <div className="flex min-w-0 flex-col gap-1.5 @3xl:gap-2.5">
        <span className="text-sm font-semibold text-accent">Up next</span>
        <h2 className="clamp-2 font-display text-lg leading-tight font-bold @3xl:text-[clamp(22px,2.8cqw,38px)] @3xl:leading-[1.08] @3xl:tracking-[-0.015em]">
          {next.title}
        </h2>
        {meta ? <span className="text-sm text-white/70">{meta}</span> : null}
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex h-11 items-center gap-2.5 rounded-full bg-inverse pr-5 pl-2 font-semibold text-inverse-fg hover:opacity-90"
          >
            <span className="relative grid size-8 place-items-center">
              {counting ? (
                <CountdownRing onDone={onPlay} className="@3xl:hidden" />
              ) : null}
              <GlyphPlay size={16} />
            </span>
            Play now
          </button>
          {counting ? (
            <button
              type="button"
              onClick={onStay}
              className="h-11 rounded-full bg-white/14 px-5 font-semibold text-white hover:bg-white/22"
            >
              Cancel
            </button>
          ) : null}
        </div>
        <span className="hidden text-xs text-white/55 @5xl:inline">
          Only your queue plays on its own.
        </span>
      </div>
    </div>
  );
}

/**
 * Over the player when a video ends, on a dark veil that blurs the last
 * frame: the next video from the viewer's queue with an 8-second countdown,
 * and a row of others to pick from. Sizes follow the player's width so it
 * all fits a 16:9 frame.
 */
export function EndScreen({
  engine,
  plan,
  playVideo,
}: {
  engine: PlayerEngine;
  plan: PlaybackPlan;
  /** Opens another video's watch page. */
  playVideo: (videoId: string) => void;
}) {
  const signedIn = useSignedIn();
  const queue = useWatchQueue();
  const [stayed, setStayed] = useState(false);
  const related = trpc.video.related.useQuery(
    { videoId: plan.videoId },
    { staleTime: 5 * 60_000 },
  );
  const watched = trpc.history.watchedVideoIds.useQuery(undefined, {
    enabled: signedIn,
    staleTime: 60_000,
  });
  const { next, alternatives } = endScreen({
    currentVideoId: plan.videoId,
    queue,
    related: related.data?.videos ?? [],
    watchedIds: new Set(watched.data ?? []),
  });

  return (
    <div className="@container absolute inset-0 z-[25] overflow-y-auto bg-[rgb(var(--scrim)/0.84)] text-white backdrop-blur-2xl animate-fade-in">
      <div className="flex min-h-full flex-col gap-5 px-4 pt-1 pb-4 @3xl:gap-[3cqw] @3xl:px-[5cqw] @3xl:pt-3 @3xl:pb-[3.5cqw]">
        {/* Starts after the player's back button, on the same line. */}
        <div className="flex min-h-12 items-center gap-3 pl-10 @xl:pl-12 @3xl:pl-[max(4px,calc(64px-5cqw))]">
          <span className="min-w-0 truncate text-sm">
            <span className="text-white/60">You finished </span>
            <span className="font-semibold">{plan.title}</span>
          </span>
          <button
            type="button"
            onClick={() => engine.play()}
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-white/14 px-3.5 text-sm font-semibold hover:bg-white/22"
          >
            <GlyphReplay size={17} />
            Replay
          </button>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-5 @3xl:gap-[3.5cqw]">
          {next ? (
            <UpNext
              next={next}
              onPlay={() => playVideo(next.videoId)}
              onStay={() => setStayed(true)}
              counting={!stayed}
            />
          ) : null}
          {alternatives.length > 0 ? (
            <section
              aria-label={next ? "Or something else" : "Watch something else"}
              className="hidden flex-col gap-3 @3xl:flex"
            >
              <h2 className="text-md font-semibold text-white/80">
                {next ? "Or something else" : "Watch something else"}
              </h2>
              <div className="grid grid-cols-4 gap-[2cqw]">
                {alternatives.map((video) => (
                  <Link
                    key={video.videoId}
                    href={`/watch/${video.videoId}`}
                    onClick={(event) => {
                      if (!isPlainClick(event)) return;
                      event.preventDefault();
                      playVideo(video.videoId);
                    }}
                    className="group flex min-w-0 flex-col gap-2"
                  >
                    <span className="relative aspect-video overflow-hidden rounded-card bg-white/6 ring-1 ring-white/10">
                      {/* biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain. */}
                      <img
                        src={
                          toBrowserUpstreamImageUrl(video.thumbnailUrl) ??
                          thumbnailFor(video.videoId)
                        }
                        alt=""
                        onError={(event) =>
                          applyVideoThumbnailImgError(event.currentTarget)
                        }
                        className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <DurationBadge seconds={video.durationSeconds} />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="clamp-2 text-sm leading-snug font-semibold group-hover:text-white">
                        {video.title}
                      </span>
                      {video.channelName ? (
                        <span className="truncate text-xs text-white/60">
                          {video.channelName}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
