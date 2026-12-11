"use client";

import Link from "next/link";
import { type CSSProperties, type MouseEvent, useState } from "react";
import { IconPlay, IconReplay } from "@/components/ui/icons";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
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
import type { PlaybackPlan } from "@/server/playback/plan.types";
import { trpc } from "@/trpc/react";

const RING_RADIUS = 13;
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

/** The countdown drawn as a ring that fills; when it closes, the next video starts. */
function CountdownRing({ onDone }: { onDone: () => void }) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="-rotate-90"
    >
      <circle
        cx="16"
        cy="16"
        r={RING_RADIUS}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="3"
      />
      <circle
        cx="16"
        cy="16"
        r={RING_RADIUS}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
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
    formatDuration(next.durationSeconds ?? undefined),
    next.channelName,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex min-w-0 items-center gap-[3cqw]">
      <div className="relative hidden aspect-video w-[34cqw] shrink-0 overflow-hidden rounded-panel bg-raised @3xl:block">
        {/* biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain. */}
        <img
          src={thumbnailFor(next.videoId)}
          alt=""
          onError={(event) => applyVideoThumbnailImgError(event.currentTarget)}
          className="size-full object-cover"
        />
        <span className="absolute top-3 left-3 rounded-badge bg-accent px-2 py-1 text-xs font-extrabold tracking-wide text-accent-fg">
          UP NEXT
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-2 @3xl:gap-3">
        <span className="text-sm text-fg-2 @3xl:hidden">Up next</span>
        <h2 className="clamp-2 font-display text-lg leading-tight font-extrabold tracking-[-0.01em] @3xl:text-[clamp(20px,2.6cqw,36px)] @3xl:leading-[1.08] @3xl:tracking-[-0.02em]">
          {next.title}
        </h2>
        {meta ? <span className="text-sm text-fg-2">{meta}</span> : null}
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex h-11 items-center gap-3 rounded-card bg-white pr-5 pl-2.5 font-bold text-black hover:opacity-90 @5xl:h-[52px] @5xl:text-[17px]"
          >
            {counting ? (
              <CountdownRing onDone={onPlay} />
            ) : (
              <IconPlay size={22} className="mx-1" />
            )}
            Play now
          </button>
          {counting ? (
            <button
              type="button"
              onClick={onStay}
              className="glass-light h-11 rounded-card px-5 font-semibold text-white hover:bg-white/25 @5xl:h-[52px] @5xl:text-[17px]"
            >
              Stay here
            </button>
          ) : null}
        </div>
        <span className="hidden text-sm text-fg-2 @5xl:inline">
          Only your queue plays on its own.
        </span>
      </div>
    </div>
  );
}

/**
 * Over the player when a video ends: the next video from the viewer's
 * queue with an 8-second countdown, and a few other videos to pick from.
 * Sizes follow the player's width so it all fits a 16:9 frame.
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
    <div className="@container absolute inset-0 z-20 overflow-y-auto bg-bg text-fg">
      <div className="flex min-h-full flex-col gap-5 px-4 pt-3 pb-4 @3xl:gap-[3cqw] @3xl:px-[4cqw] @3xl:pt-6 @3xl:pb-[3cqw]">
        {/* Starts after the player's back button, on the same line. */}
        <div className="flex min-h-11 items-center gap-3 pl-14 @3xl:pl-16">
          <span className="min-w-0 truncate text-sm">
            <span className="text-fg-2">You finished </span>
            <span className="font-semibold">{plan.title}</span>
          </span>
          <button
            type="button"
            onClick={() => engine.play()}
            className="glass-light ml-auto inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-white hover:bg-white/25"
          >
            <IconReplay size={16} />
            Replay
          </button>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-5 @3xl:gap-[3cqw]">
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
              aria-label="Or watch something else"
              className="hidden flex-col gap-3 @3xl:flex"
            >
              <h2 className="font-display text-lg font-bold">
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
                    <span className="relative aspect-video overflow-hidden rounded-card bg-raised">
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
                        className="size-full object-cover transition-transform group-hover:scale-[1.03]"
                      />
                    </span>
                    <span className="clamp-2 text-sm font-semibold">
                      {video.title}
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
