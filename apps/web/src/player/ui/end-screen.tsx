"use client";

import Link from "next/link";
import { type CSSProperties, useState } from "react";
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
    <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3 @3xl:gap-4">
      <div className="relative hidden aspect-video max-h-[400px] overflow-hidden rounded-panel bg-raised @3xl:block">
        {/* biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain. */}
        <img
          src={thumbnailFor(next.videoId)}
          alt=""
          onError={(event) => applyVideoThumbnailImgError(event.currentTarget)}
          className="size-full object-cover"
        />
        <span className="absolute top-4 left-4 rounded-badge bg-accent px-2 py-1 text-xs font-extrabold tracking-wide text-accent-fg">
          UP NEXT
        </span>
      </div>
      <span className="text-sm text-fg-2 @3xl:hidden">Up next</span>
      <h2 className="font-display text-lg leading-tight font-extrabold tracking-[-0.01em] @3xl:text-[36px] @3xl:leading-[1.05] @3xl:tracking-[-0.02em]">
        {next.title}
      </h2>
      {meta ? (
        <span className="text-sm text-fg-2 @3xl:text-[15px]">{meta}</span>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onPlay}
          className="inline-flex h-11 items-center gap-3 rounded-card bg-white pr-5 pl-2.5 font-bold text-black hover:opacity-90 @3xl:h-[52px] @3xl:text-[17px]"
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
            className="glass-light h-11 rounded-card px-5 font-semibold text-white hover:bg-white/25 @3xl:h-[52px] @3xl:text-[17px]"
          >
            Stay here
          </button>
        ) : null}
        <span className="hidden text-sm text-fg-2 @3xl:inline">
          Only your queue plays on its own.
        </span>
      </div>
    </div>
  );
}

/**
 * Over the player when a video ends: the next video from the viewer's
 * queue with an 8-second countdown, and a few other videos to pick from.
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

  const playNext = () => {
    if (next) playVideo(next.videoId);
  };

  return (
    <div className="@container absolute inset-0 z-20 overflow-y-auto bg-bg/95 text-fg">
      {/* Top padding leaves the player's back button clear. */}
      <div className="flex min-h-full flex-col gap-6 px-4 pt-16 pb-4 @3xl:gap-8 @3xl:px-12 @3xl:pt-24 @3xl:pb-10">
        <div className="flex flex-1 flex-wrap items-start gap-10">
          <div className="hidden max-w-[460px] flex-[1_1_380px] flex-col gap-3 @4xl:flex">
            <div className="relative aspect-video overflow-hidden rounded-card bg-raised">
              {plan.poster ? (
                // biome-ignore lint/performance/noImgElement: upstream poster through the app's proxy.
                <img
                  src={plan.poster}
                  alt=""
                  className="size-full object-cover"
                />
              ) : null}
              <span className="absolute inset-0 bg-[rgb(10_12_17/0.55)]" />
              <button
                type="button"
                onClick={() => engine.play()}
                className="glass-light absolute top-1/2 left-1/2 inline-flex h-11 -translate-1/2 items-center gap-2 rounded-full px-4.5 font-semibold text-white hover:bg-white/25"
              >
                <IconReplay size={18} />
                Replay
              </button>
            </div>
            <span className="text-sm text-fg-2">You finished</span>
            <span className="text-[17px] font-bold">{plan.title}</span>
            {plan.channelName ? (
              <span className="text-sm text-fg-2">{plan.channelName}</span>
            ) : null}
          </div>
          {next ? (
            <UpNext
              next={next}
              onPlay={playNext}
              onStay={() => setStayed(true)}
              counting={!stayed}
            />
          ) : (
            <div className="flex flex-col gap-3 @4xl:hidden">
              <span className="text-sm text-fg-2">You finished</span>
              <span className="text-lg font-bold">{plan.title}</span>
              <button
                type="button"
                onClick={() => engine.play()}
                className="glass-light inline-flex h-11 w-fit items-center gap-2 rounded-full px-4.5 font-semibold text-white hover:bg-white/25"
              >
                <IconReplay size={18} />
                Replay
              </button>
            </div>
          )}
        </div>
        {alternatives.length > 0 ? (
          <section
            aria-label="Or watch something else"
            className="hidden flex-col gap-3 @3xl:flex"
          >
            <h2 className="font-display text-lg font-bold">
              Or something else
            </h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
              {alternatives.map((video) => (
                <Link
                  key={video.videoId}
                  href={`/watch/${video.videoId}`}
                  className="group flex flex-col gap-2"
                >
                  <span className="relative aspect-video overflow-hidden rounded-card bg-raised">
                    {/* biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain. */}
                    <img
                      src={
                        toBrowserUpstreamImageUrl(video.thumbnailUrl) ??
                        thumbnailFor(video.videoId)
                      }
                      alt=""
                      loading="lazy"
                      onError={(event) =>
                        applyVideoThumbnailImgError(event.currentTarget)
                      }
                      className="size-full object-cover transition-transform group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className="clamp-2 text-sm font-semibold">
                    {video.title}
                  </span>
                  {video.channelName ? (
                    <span className="truncate text-xs text-muted">
                      {video.channelName}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
