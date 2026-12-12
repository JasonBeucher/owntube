"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconButton } from "@/components/ui/button";
import {
  IconClose,
  IconExpand,
  IconPause,
  IconPlay,
  IconReplay,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { isBusy } from "@/player/core/media-state";
import { showsMiniPlayer } from "@/player/core/mini-player";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import {
  PlayerSurface,
  usePlayerEngine,
  usePlayerState,
} from "@/player/react/player-context";

function MiniProgress({ engine }: { engine: PlayerEngine }) {
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const duration = usePlayerState(engine, (s) => s.duration);
  const fraction =
    Number.isFinite(duration) && duration > 0
      ? Math.min(1, currentTime / duration)
      : 0;
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-0.5 bg-white/15"
    >
      <div
        className="h-full origin-left bg-accent"
        style={{ transform: `scaleX(${fraction})` }}
      />
    </div>
  );
}

/**
 * The main player once the viewer leaves the watch page: a floating card on
 * desktop, a bar above the navigation capsule on phones. Same `<video>`, moved here by
 * the engine, so playback never restarts.
 */
export function MiniPlayer({ aboveTabBar }: { aboveTabBar: boolean }) {
  const engine = usePlayerEngine();
  const pathname = usePathname();
  const plan = usePlayerState(engine, (s) => s.plan);
  const media = usePlayerState(engine, (s) => s.media);

  if (!engine || !plan) return null;
  if (
    !showsMiniPlayer({
      loaded: { videoId: plan.videoId, purpose: plan.purpose },
      pathname,
    })
  ) {
    return null;
  }

  const ended = media.status === "ended";
  const playing = media.intent === "play" && !ended;
  const watchHref = `/watch/${plan.videoId}`;
  const playLabel = ended ? "Replay" : playing ? "Pause" : "Play";
  const PlayIcon = ended ? IconReplay : playing ? IconPause : IconPlay;

  return (
    <>
      {/* Keeps the last row of the page clear of the bar on phones. */}
      <div aria-hidden="true" className="h-[76px] md:hidden" />
      <aside
        aria-label="Mini player"
        className={cn(
          "fixed z-50 overflow-hidden border border-line bg-surface/95 text-fg shadow-float backdrop-blur-md",
          "max-md:inset-x-2 max-md:flex max-md:h-16 max-md:items-center max-md:rounded-card",
          aboveTabBar
            ? "max-md:bottom-[calc(74px+env(safe-area-inset-bottom))]"
            : "max-md:bottom-[calc(8px+env(safe-area-inset-bottom))]",
          "md:right-6 md:bottom-6 md:w-[360px] md:rounded-panel lg:w-[400px]",
        )}
      >
        <div className="group/mini relative shrink-0 bg-black max-md:h-full max-md:aspect-video md:aspect-video md:w-full">
          <PlayerSurface
            engine={engine}
            slot="mini"
            className="absolute inset-0"
          />
          {/* On phones the whole picture opens the watch page; the title link carries the name. */}
          <Link
            href={watchHref}
            tabIndex={-1}
            aria-hidden="true"
            className="absolute inset-0 md:hidden"
          />
          {isBusy(media) ? (
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 size-8 -translate-1/2 animate-spin rounded-full border-[3px] border-white/25 border-t-white max-md:size-5 max-md:border-2"
            />
          ) : null}
          <div className="absolute inset-0 bg-black/45 text-white opacity-0 transition-opacity group-focus-within/mini:opacity-100 group-hover/mini:opacity-100 pointer-coarse:opacity-100 max-md:hidden">
            <IconButton
              asChild
              label="Expand"
              variant="overlay"
              size="sm"
              className="absolute top-2 left-2"
            >
              <Link href={watchHref}>
                <IconExpand />
              </Link>
            </IconButton>
            <IconButton
              label="Close player"
              variant="overlay"
              size="sm"
              onClick={() => engine.unload()}
              className="absolute top-2 right-2"
            >
              <IconClose />
            </IconButton>
            <IconButton
              label={playLabel}
              variant="overlay"
              size="lg"
              onClick={() => engine.togglePlay()}
              className="absolute top-1/2 left-1/2 -translate-1/2"
            >
              <PlayIcon />
            </IconButton>
          </div>
          <MiniProgress engine={engine} />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1 max-md:pr-1 md:px-4 md:py-3">
          <Link
            href={watchHref}
            className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:px-3 max-md:py-2"
          >
            <span className="truncate text-sm font-semibold">{plan.title}</span>
            {plan.channelName ? (
              <span className="truncate text-xs text-muted">
                {plan.channelName}
              </span>
            ) : null}
          </Link>
          <IconButton
            label={playLabel}
            onClick={() => engine.togglePlay()}
            className="md:hidden"
          >
            <PlayIcon />
          </IconButton>
          <IconButton
            label="Close player"
            onClick={() => engine.unload()}
            className="md:hidden"
          >
            <IconClose />
          </IconButton>
        </div>
      </aside>
    </>
  );
}
