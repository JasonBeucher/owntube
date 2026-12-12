"use client";

import {
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { formatClock } from "@/player/core/format";
import { isBusy } from "@/player/core/media-state";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";
import {
  GlyphCaptions,
  GlyphDefaultView,
  GlyphExitFullscreen,
  GlyphFullscreen,
  GlyphMiniPlayer,
  GlyphMuted,
  GlyphNext,
  GlyphPause,
  GlyphPlay,
  GlyphReplay,
  GlyphSettings,
  GlyphTheater,
  GlyphVolumeHigh,
  GlyphVolumeLow,
} from "@/player/ui/player-glyphs";
import { chapterAt, ProgressBar } from "@/player/ui/progress-bar";
import { useQualityBadge } from "@/player/ui/settings-panel";

/** Seconds behind the live edge before "Go to live" lights up. */
const LIVE_EDGE_SECONDS = 15;
/** Volume keys and clicks move by this much. */
const VOLUME_STEP = 0.05;

type TipAlign = "center" | "start" | "end";

const TIP_ALIGN: Record<TipAlign, string> = {
  center: "left-1/2 -translate-x-1/2",
  start: "left-0",
  end: "right-0",
};

/**
 * The label over a control, shown on hover after a beat or at once on
 * keyboard focus. It clears the seek bar above the buttons, and hides
 * while the menu its button opened is showing.
 */
function Tip({ text, align }: { text: string; align: TipAlign }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute bottom-[calc(100%+22px)] z-10 rounded-badge bg-[rgb(var(--scrim)/0.88)] px-2 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 transition-opacity duration-150",
        "group-hover/tip:opacity-100 group-hover/tip:delay-200 group-focus-visible/tip:opacity-100 group-aria-expanded/tip:hidden",
        TIP_ALIGN[align],
      )}
    >
      {text}
    </span>
  );
}

type PlayerButtonProps = {
  label: string;
  /** Key that does the same, shown in the tip and announced. */
  shortcut?: string;
  /** Where the tip sits; null for touch layouts, which have none. */
  tip?: TipAlign | null;
  children: ReactNode;
  className?: string;
} & Omit<
  ComponentProps<"button">,
  "type" | "title" | "children" | "aria-label" | "className"
>;

export function PlayerButton({
  label,
  shortcut,
  tip = "center",
  children,
  className,
  ...rest
}: PlayerButtonProps) {
  return (
    <button
      // A clicked button keeps no focus, so Space still plays and pauses
      // instead of pressing it again; keyboard focus is unchanged.
      onMouseDown={(event) => event.preventDefault()}
      {...rest}
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      className={cn(
        "group/tip relative grid size-12 shrink-0 place-items-center rounded-full text-white/90 transition-colors duration-150 hover:text-white [&>svg]:size-6",
        className,
      )}
    >
      {children}
      {tip ? (
        <Tip text={shortcut ? `${label} (${shortcut})` : label} align={tip} />
      ) : null}
    </button>
  );
}

function PlayToggle({
  engine,
  tip,
}: {
  engine: PlayerEngine | null;
  tip: TipAlign | null;
}) {
  const status = usePlayerState(engine, (s) => s.media.status);
  const intent = usePlayerState(engine, (s) => s.media.intent);
  const ended = status === "ended";
  const playing = intent === "play" && !ended;
  return (
    <PlayerButton
      label={ended ? "Replay" : playing ? "Pause" : "Play"}
      shortcut={ended ? undefined : "k"}
      tip={tip}
      onClick={() => engine?.togglePlay()}
      className="[&>svg]:size-7"
    >
      {ended ? <GlyphReplay /> : playing ? <GlyphPause /> : <GlyphPlay />}
    </PlayerButton>
  );
}

function VolumeSlider({
  engine,
  value,
}: {
  engine: PlayerEngine | null;
  value: number;
}) {
  const [dragging, setDragging] = useState(false);
  const percent = Math.round(value * 100);

  const setFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    engine?.setVolume((event.clientX - rect.left) / rect.width);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = {
      ArrowRight: VOLUME_STEP,
      ArrowUp: VOLUME_STEP,
      ArrowLeft: -VOLUME_STEP,
      ArrowDown: -VOLUME_STEP,
    };
    if (event.key in steps) {
      event.preventDefault();
      engine?.setVolume(value + (steps[event.key] ?? 0));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      engine?.setVolume(event.key === "Home" ? 0 : 1);
    }
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Volume"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%`}
      className="relative mx-2 h-12 w-[52px] cursor-pointer touch-none"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
        setFromPointer(event);
      }}
      onPointerMove={(event) => {
        if (dragging) setFromPointer(event);
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={onKeyDown}
    >
      <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/30">
        <span
          className="block h-full bg-white"
          style={{ width: `${percent}%` }}
        />
      </span>
      <span
        aria-hidden="true"
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
        style={{ left: `${percent}%` }}
      />
    </div>
  );
}

/** Mute button; the slider slides out beside it on hover or focus. */
function VolumeControl({ engine }: { engine: PlayerEngine | null }) {
  const volume = usePlayerState(engine, (s) => s.volume);
  const muted = usePlayerState(engine, (s) => s.muted);
  const silent = muted || volume === 0;
  return (
    <div className="group/volume flex items-center">
      <PlayerButton
        label={silent ? "Unmute" : "Mute"}
        shortcut="m"
        onClick={() => engine?.toggleMute()}
      >
        {silent ? (
          <GlyphMuted />
        ) : volume < 0.5 ? (
          <GlyphVolumeLow />
        ) : (
          <GlyphVolumeHigh />
        )}
      </PlayerButton>
      <div className="w-0 overflow-hidden opacity-0 transition-[width,opacity] duration-200 ease-out group-focus-within/volume:w-[68px] group-focus-within/volume:opacity-100 group-hover/volume:w-[68px] group-hover/volume:opacity-100">
        <VolumeSlider engine={engine} value={silent ? 0 : volume} />
      </div>
    </div>
  );
}

function LiveBadge({ engine }: { engine: PlayerEngine | null }) {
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
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2 text-[13px] font-bold tracking-wide text-white enabled:hover:bg-white/12"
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

/** "3:20 / 13:09"; a click shows the time left instead, as on YouTube. */
function TimeDisplay({ engine }: { engine: PlayerEngine | null }) {
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const duration = usePlayerState(engine, (s) => s.duration);
  const [remaining, setRemaining] = useState(false);
  const known = Number.isFinite(duration) && duration > 0;
  return (
    <button
      type="button"
      aria-pressed={remaining}
      onClick={() => setRemaining((shown) => !shown)}
      className="group/tip relative h-8 shrink-0 rounded-full px-2 text-[13px] font-medium whitespace-nowrap text-white tabular-nums"
    >
      {remaining && known
        ? `−${formatClock(duration - currentTime)}`
        : formatClock(currentTime)}
      {known ? (
        <span className="text-white/65"> / {formatClock(duration)}</span>
      ) : null}
      <Tip
        text={remaining ? "Show elapsed time" : "Show remaining time"}
        align="start"
      />
    </button>
  );
}

function CaptionsButton({
  engine,
  tip,
}: {
  engine: PlayerEngine | null;
  tip: TipAlign | null;
}) {
  const hasCaptions = usePlayerState(
    engine,
    (s) => (s.plan?.captions.length ?? 0) > 0,
  );
  const captionsOn = usePlayerState(engine, (s) => s.captionsId !== null);
  if (!hasCaptions) return null;
  return (
    <PlayerButton
      label={captionsOn ? "Turn captions off" : "Turn captions on"}
      shortcut="c"
      tip={tip}
      aria-pressed={captionsOn}
      onClick={() => engine?.toggleCaptions()}
    >
      <GlyphCaptions />
      <span
        aria-hidden="true"
        className={cn(
          "absolute bottom-[9px] left-1/2 h-[3px] w-[18px] -translate-x-1/2 rounded-full bg-accent transition-transform duration-150 ease-out",
          captionsOn ? "scale-x-100" : "scale-x-0",
        )}
      />
    </PlayerButton>
  );
}

function SettingsButton({
  engine,
  open,
  onToggle,
  presentation,
  tip,
}: {
  engine: PlayerEngine | null;
  open: boolean;
  onToggle: () => void;
  presentation: "menu" | "dialog";
  tip: TipAlign | null;
}) {
  const badge = useQualityBadge(engine);
  return (
    <PlayerButton
      label="Settings"
      tip={tip}
      data-settings-toggle
      aria-haspopup={presentation}
      aria-expanded={open}
      onClick={onToggle}
    >
      <GlyphSettings
        className={cn(
          "transition-transform duration-300 ease-out",
          open && "rotate-[30deg]",
        )}
      />
      {badge ? (
        <span
          aria-hidden="true"
          className="absolute top-[9px] right-[5px] rounded-[3px] bg-accent px-[3px] text-[9px] leading-[12px] font-extrabold text-accent-fg"
        >
          {badge}
        </span>
      ) : null}
    </PlayerButton>
  );
}

function FullscreenButton({
  fullscreen,
  onToggle,
  tip,
}: {
  fullscreen: boolean;
  onToggle: () => void;
  tip: TipAlign | null;
}) {
  return (
    <PlayerButton
      label={fullscreen ? "Exit full screen" : "Full screen"}
      shortcut="f"
      tip={tip}
      onClick={onToggle}
    >
      {fullscreen ? <GlyphExitFullscreen /> : <GlyphFullscreen />}
    </PlayerButton>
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
 * The wide player's controls, along the bottom edge as on YouTube: the seek
 * bar across the whole width, then one row of buttons, playback and time
 * on the left, captions, settings and the view on the right.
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
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const chapters = usePlayerState(engine, (s) => s.plan?.chapters);
  const isLive = usePlayerState(engine, (s) => s.plan?.isLive ?? false);
  const chapter = chapterAt(chapters ?? [], currentTime);

  return (
    <div className="flex flex-col text-white">
      {isLive ? null : (
        <div className="px-1">
          <ProgressBar engine={engine} />
        </div>
      )}
      <div className="flex h-12 items-center">
        <div className="flex min-w-0 flex-1 items-center">
          <PlayToggle engine={engine} tip="start" />
          {onNext ? (
            <PlayerButton label="Next" shortcut="Shift+N" onClick={onNext}>
              <GlyphNext />
            </PlayerButton>
          ) : null}
          <VolumeControl engine={engine} />
          {isLive ? (
            <LiveBadge engine={engine} />
          ) : (
            <TimeDisplay engine={engine} />
          )}
          {chapter && !isLive ? (
            <span className="min-w-0 truncate text-[13px] text-white/85 max-md:hidden">
              <span aria-hidden="true" className="mr-1.5 text-white/50">
                •
              </span>
              {chapter}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center">
          <CaptionsButton engine={engine} tip="center" />
          <SettingsButton
            engine={engine}
            open={settingsOpen}
            onToggle={onToggleSettings}
            presentation="menu"
            tip="center"
          />
          {onMini ? (
            <PlayerButton
              label="Mini player"
              shortcut="i"
              onClick={onMini}
              className="max-md:hidden"
            >
              <GlyphMiniPlayer />
            </PlayerButton>
          ) : null}
          {theater ? (
            <PlayerButton
              label={theater.active ? "Default view" : "Theater mode"}
              shortcut="t"
              aria-pressed={theater.active}
              onClick={theater.toggle}
              className="max-lg:hidden"
            >
              {theater.active ? <GlyphDefaultView /> : <GlyphTheater />}
            </PlayerButton>
          ) : null}
          <FullscreenButton
            fullscreen={fullscreen}
            onToggle={onToggleFullscreen}
            tip="end"
          />
        </div>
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
  onNext?: (() => void) | null;
  className?: string;
};

/**
 * The phone layout, as in YouTube's app: the picture dims, play sits in
 * the middle, captions and settings at the top right (the player keeps
 * minimize across from them), time and full screen along the bottom. The
 * seek line on the bottom edge is drawn by the player too, so it stays
 * when these fade. Taps between the buttons reach the picture.
 */
export function CompactControls({
  engine,
  settingsOpen,
  onToggleSettings,
  fullscreen,
  onToggleFullscreen,
  onNext,
  className,
}: CompactControlsProps) {
  const media = usePlayerState(engine, (s) => s.media);
  const failed = usePlayerState(engine, (s) => s.failure !== null);
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const duration = usePlayerState(engine, (s) => s.duration);
  const isLive = usePlayerState(engine, (s) => s.plan?.isLive ?? false);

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
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[rgb(var(--scrim)/0.45)]"
      />
      <div className="absolute top-1 right-1 flex items-center">
        <CaptionsButton engine={engine} tip={null} />
        <SettingsButton
          engine={engine}
          open={settingsOpen}
          onToggle={onToggleSettings}
          presentation="dialog"
          tip={null}
        />
      </div>

      {/* The error message and its buttons take the middle instead. */}
      <div
        className={cn(
          "absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-9",
          failed && "hidden",
        )}
      >
        {onNext ? <span className="size-12" /> : null}
        {/* While loading, the spinner shows through in its place. */}
        {isBusy(media) ? (
          <span className="size-16" />
        ) : (
          <button
            type="button"
            aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}
            onClick={() => engine?.togglePlay()}
            className="grid size-16 place-items-center rounded-full bg-[rgb(var(--scrim)/0.5)] transition-transform duration-150 ease-out active:scale-90 [&>svg]:size-8"
          >
            {ended ? <GlyphReplay /> : playing ? <GlyphPause /> : <GlyphPlay />}
          </button>
        )}
        {onNext ? (
          <PlayerButton
            label="Next"
            tip={null}
            onClick={onNext}
            className="bg-[rgb(var(--scrim)/0.5)]"
          >
            <GlyphNext />
          </PlayerButton>
        ) : null}
      </div>

      <div className="absolute inset-x-0 bottom-3 flex items-center pr-1 pl-4">
        {isLive ? (
          <LiveBadge engine={engine} />
        ) : (
          <span className="text-xs font-semibold tabular-nums">
            {formatClock(currentTime)}
            {known ? (
              <span className="text-white/65"> / {formatClock(duration)}</span>
            ) : null}
          </span>
        )}
        <span className="flex-1" />
        <FullscreenButton
          fullscreen={fullscreen}
          onToggle={onToggleFullscreen}
          tip={null}
        />
      </div>
    </div>
  );
}
