"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  IconBack10,
  IconCaptions,
  IconExitFullscreen,
  IconForward10,
  IconFullscreen,
  IconMuted,
  IconNext,
  IconPause,
  IconPip,
  IconPlay,
  IconReplay,
  IconSettings,
  IconTheater,
  IconVolume,
  IconVolumeLow,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { formatClock } from "@/player/core/format";
import { isBusy } from "@/player/core/media-state";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";
import { chapterAt, ProgressBar } from "@/player/ui/progress-bar";
import { useSettingsSummary } from "@/player/ui/settings-panel";

/** Seconds behind the live edge before "Go to live" lights up. */
const LIVE_EDGE_SECONDS = 15;

function BarButton({
  label,
  pressed,
  children,
  className,
  ...rest
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
  className?: string;
} & Omit<ComponentProps<"button">, "type" | "title" | "children">) {
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/10 [&_svg]:size-[22px]",
        className,
      )}
    >
      {children}
    </button>
  );
}

function VolumeControl({ engine }: { engine: PlayerEngine | null }) {
  const volume = usePlayerState(engine, (s) => s.volume);
  const muted = usePlayerState(engine, (s) => s.muted);
  const silent = muted || volume === 0;
  const percent = Math.round((silent ? 0 : volume) * 100);
  return (
    <div className="group/volume flex items-center">
      <BarButton
        label={silent ? "Unmute (m)" : "Mute (m)"}
        onClick={() => engine?.toggleMute()}
      >
        {silent ? (
          <IconMuted />
        ) : volume < 0.5 ? (
          <IconVolumeLow />
        ) : (
          <IconVolume />
        )}
      </BarButton>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={percent}
        aria-label="Volume"
        aria-valuetext={`${percent}%`}
        onChange={(event) =>
          engine?.setVolume(Number(event.target.value) / 100)
        }
        className="h-1 w-0 cursor-pointer accent-white opacity-0 transition-[width,opacity,margin] group-focus-within/volume:mr-2 group-focus-within/volume:w-20 group-focus-within/volume:opacity-100 group-hover/volume:mr-2 group-hover/volume:w-20 group-hover/volume:opacity-100 max-md:hidden"
      />
    </div>
  );
}

function LiveButton({ engine }: { engine: PlayerEngine | null }) {
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const liveEdge = usePlayerState(engine, (s) => s.liveEdge);
  const behind =
    liveEdge !== null && liveEdge - currentTime > LIVE_EDGE_SECONDS;
  return (
    <button
      type="button"
      onClick={() => engine?.goLive()}
      disabled={!behind}
      aria-label={behind ? "Go to live" : "Playing live"}
      className="ml-2 inline-flex h-8 items-center gap-2 rounded-badge px-2 text-sm font-bold tracking-wide text-white enabled:hover:bg-white/10"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          behind ? "bg-white/50" : "bg-live",
        )}
      />
      LIVE
    </button>
  );
}

export type ControlBarProps = {
  engine: PlayerEngine | null;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  theater?: { active: boolean; toggle: () => void };
  onNext?: (() => void) | null;
  onMini?: (() => void) | null;
};

/**
 * The floating glass bar: seek bar on top, buttons below, as in the design.
 * The settings panel it opens is placed by the player, next to the bar.
 */
export function ControlBar({
  engine,
  settingsOpen,
  onToggleSettings,
  fullscreen,
  onToggleFullscreen,
  theater,
  onNext,
  onMini,
}: ControlBarProps) {
  const status = usePlayerState(engine, (s) => s.media.status);
  const intent = usePlayerState(engine, (s) => s.media.intent);
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const duration = usePlayerState(engine, (s) => s.duration);
  const chapters = usePlayerState(engine, (s) => s.plan?.chapters);
  const isLive = usePlayerState(engine, (s) => s.plan?.isLive ?? false);
  const hasCaptions = usePlayerState(
    engine,
    (s) => (s.plan?.captions.length ?? 0) > 0,
  );
  const captionsOn = usePlayerState(engine, (s) => s.captionsId !== null);
  const summary = useSettingsSummary(engine);

  const ended = status === "ended";
  const playing = intent === "play" && !ended;
  const chapter = chapterAt(chapters ?? [], currentTime);
  const known = Number.isFinite(duration) && duration > 0;

  return (
    <div className="glass flex flex-col gap-1 rounded-bar border border-white/12 px-3 pt-3 pb-1.5 text-white sm:px-5 sm:pt-4 sm:pb-2.5">
      {isLive ? null : <ProgressBar engine={engine} />}
      <div className="flex items-center gap-0.5">
        <BarButton
          label={ended ? "Replay" : playing ? "Pause (k)" : "Play (k)"}
          onClick={() => engine?.togglePlay()}
        >
          {ended ? <IconReplay /> : playing ? <IconPause /> : <IconPlay />}
        </BarButton>
        {isLive ? null : (
          <>
            <BarButton
              label="Back 10 seconds (j)"
              onClick={() => engine?.seekBy(-10)}
              className="max-sm:hidden"
            >
              <IconBack10 />
            </BarButton>
            <BarButton
              label="Forward 10 seconds (l)"
              onClick={() => engine?.seekBy(10)}
              className="max-sm:hidden"
            >
              <IconForward10 />
            </BarButton>
          </>
        )}
        <VolumeControl engine={engine} />
        {isLive ? (
          <LiveButton engine={engine} />
        ) : (
          <span className="ml-2 text-sm font-semibold tabular-nums">
            {formatClock(currentTime)}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate px-3 text-center text-sm text-fg-2 max-md:invisible">
          {chapter}
        </span>
        {known && !isLive ? (
          <span className="mr-2 text-sm text-fg-2 tabular-nums">
            −{formatClock(duration - currentTime)}
          </span>
        ) : null}
        {hasCaptions ? (
          <BarButton
            label={
              captionsOn ? "Turn captions off (c)" : "Turn captions on (c)"
            }
            pressed={captionsOn}
            onClick={() => engine?.toggleCaptions()}
          >
            <IconCaptions
              className={captionsOn ? "fill-white/25" : undefined}
            />
          </BarButton>
        ) : null}
        <button
          type="button"
          data-settings-toggle
          aria-label="Quality and speed"
          aria-haspopup="menu"
          aria-expanded={settingsOpen}
          onClick={onToggleSettings}
          className="h-11 shrink-0 rounded-full px-2.5 text-sm font-semibold whitespace-nowrap tabular-nums hover:bg-white/10"
        >
          {summary || "Settings"}
        </button>
        {onNext ? (
          <BarButton label="Next video (Shift+N)" onClick={onNext}>
            <IconNext />
          </BarButton>
        ) : null}
        {onMini ? (
          <BarButton
            label="Mini player (i)"
            onClick={onMini}
            className="max-md:hidden"
          >
            <IconPip />
          </BarButton>
        ) : null}
        {theater ? (
          <BarButton
            label={theater.active ? "Default view (t)" : "Theater mode (t)"}
            pressed={theater.active}
            onClick={theater.toggle}
            className="max-lg:hidden"
          >
            <IconTheater />
          </BarButton>
        ) : null}
        <BarButton
          label={fullscreen ? "Exit full screen (f)" : "Full screen (f)"}
          onClick={onToggleFullscreen}
        >
          {fullscreen ? <IconExitFullscreen /> : <IconFullscreen />}
        </BarButton>
      </div>
    </div>
  );
}

export type CompactControlsProps = {
  engine: PlayerEngine | null;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  className?: string;
};

/**
 * The phone layout, after the mobile design: play in the middle, time and
 * full screen along the bottom, captions and settings at the top right, and
 * the seek bar as a thin line on the bottom edge. Taps between the buttons
 * reach the player, which shows or hides the controls.
 */
export function CompactControls({
  engine,
  settingsOpen,
  onToggleSettings,
  fullscreen,
  onToggleFullscreen,
  className,
}: CompactControlsProps) {
  const media = usePlayerState(engine, (s) => s.media);
  const failed = usePlayerState(engine, (s) => s.failure !== null);
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const duration = usePlayerState(engine, (s) => s.duration);
  const isLive = usePlayerState(engine, (s) => s.plan?.isLive ?? false);
  const hasCaptions = usePlayerState(
    engine,
    (s) => (s.plan?.captions.length ?? 0) > 0,
  );
  const captionsOn = usePlayerState(engine, (s) => s.captionsId !== null);

  const ended = media.status === "ended";
  const playing = media.intent === "play" && !ended;
  const known = Number.isFinite(duration) && duration > 0;

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 text-white [&_button]:pointer-events-auto",
        className,
      )}
    >
      <div className="absolute top-1.5 right-1.5 flex">
        {hasCaptions ? (
          <BarButton
            label={captionsOn ? "Turn captions off" : "Turn captions on"}
            pressed={captionsOn}
            onClick={() => engine?.toggleCaptions()}
          >
            <IconCaptions
              className={captionsOn ? "fill-white/25" : undefined}
            />
          </BarButton>
        ) : null}
        <BarButton
          label="Settings"
          data-settings-toggle
          aria-haspopup="dialog"
          aria-expanded={settingsOpen}
          onClick={onToggleSettings}
        >
          <IconSettings />
        </BarButton>
      </div>

      {/* The error message and its retry button take the middle instead. */}
      <div
        className={cn(
          "absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-8",
          failed && "hidden",
        )}
      >
        {isLive ? null : (
          <BarButton
            label="Back 10 seconds"
            onClick={() => engine?.seekBy(-10)}
          >
            <IconBack10 />
          </BarButton>
        )}
        {/* While loading, the spinner shows through in its place. */}
        {isBusy(media) ? (
          <span className="size-14" />
        ) : (
          <button
            type="button"
            aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}
            onClick={() => engine?.togglePlay()}
            className="grid size-14 place-items-center rounded-full bg-[rgb(22_26_36/0.6)] [&_svg]:size-7"
          >
            {ended ? <IconReplay /> : playing ? <IconPause /> : <IconPlay />}
          </button>
        )}
        {isLive ? null : (
          <BarButton
            label="Forward 10 seconds"
            onClick={() => engine?.seekBy(10)}
          >
            <IconForward10 />
          </BarButton>
        )}
      </div>

      {isLive ? null : <ProgressBar engine={engine} variant="line" />}
      <div className="absolute inset-x-0 bottom-1.5 flex items-center pr-1 pl-3">
        {isLive ? (
          <LiveButton engine={engine} />
        ) : (
          <span className="text-xs font-semibold tabular-nums">
            {formatClock(currentTime)}
            {known ? ` / ${formatClock(duration)}` : null}
          </span>
        )}
        <BarButton
          label={fullscreen ? "Exit full screen" : "Full screen"}
          onClick={onToggleFullscreen}
          className="ml-auto"
        >
          {fullscreen ? <IconExitFullscreen /> : <IconFullscreen />}
        </BarButton>
      </div>
    </div>
  );
}
