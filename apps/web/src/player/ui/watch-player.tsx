"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { hasInAppHistory } from "@/lib/in-app-navigation";
import { cn } from "@/lib/utils";
import { showsEndScreen } from "@/player/core/autoplay-next";
import type { PlayerCommand } from "@/player/core/hotkeys";
import { initialPosition } from "@/player/core/resume";
import type { SourceKind } from "@/player/core/source-selection";
import { nextInQueue } from "@/player/core/watch-queue";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import {
  PlayerSurface,
  usePlayerEngine,
  usePlayerState,
} from "@/player/react/player-context";
import { useFullscreen } from "@/player/react/use-fullscreen";
import { useIdle } from "@/player/react/use-idle";
import { usePictureGestures } from "@/player/react/use-picture-gestures";
import {
  type BezelGlyph,
  usePlayerFeedback,
} from "@/player/react/use-player-feedback";
import { usePlayerHotkeys } from "@/player/react/use-player-hotkeys";
import { useTheater } from "@/player/react/use-theater";
import { useWatchQueue, watchQueue } from "@/player/react/watch-queue";
import {
  CompactControls,
  ControlBar,
  PlayerButton,
} from "@/player/ui/control-bar";
import { EndScreen } from "@/player/ui/end-screen";
import {
  Bezel,
  CaptionOverlay,
  DebugOverlay,
  SeekIndicator,
  SponsorOverlay,
  StatusOverlay,
  TopNotice,
} from "@/player/ui/overlays";
import { GlyphBack, GlyphMinimize } from "@/player/ui/player-glyphs";
import { ProgressBar } from "@/player/ui/progress-bar";
import { SettingsPanel } from "@/player/ui/settings-panel";
import type { PlaybackPlan } from "@/server/playback/plan.types";

export type WatchPlayerProps = {
  plan: PlaybackPlan;
  /** `?t=` on the URL, in seconds. */
  startParam: number | null;
  /** `?source=hls|muxed|split`. */
  override: SourceKind | null;
  /** `?playerDebug=1`. */
  debug: boolean;
  theaterDefault: boolean;
};

function volumeGlyph(engine: PlayerEngine): BezelGlyph {
  const { volume, muted } = engine.store.getState();
  if (muted || volume === 0) return "muted";
  return volume < 0.5 ? "volume-low" : "volume-high";
}

/**
 * The watch page player, laid out as YouTube's: the picture edge to edge,
 * a soft shade at the bottom under the seek bar and one row of controls,
 * the title at the top in full screen and theater mode. Everything fades
 * after three seconds of stillness while the video plays. A player
 * narrower than 576 px, a phone held upright, gets the app layout: dimmed
 * picture, play in the middle, a seek line on the bottom edge, double tap
 * on a side to jump ten seconds. Holding the picture plays at double speed.
 * Always dark, whatever the theme.
 */
export function WatchPlayer({
  plan,
  startParam,
  override,
  debug,
  theaterDefault,
}: WatchPlayerProps) {
  const engine = usePlayerEngine();
  const router = useRouter();
  const frameRef = useRef<HTMLElement>(null);
  // The wide layout opens the settings as a menu over the controls, the
  // phone layout as a bottom sheet.
  const [settings, setSettings] = useState<"popover" | "sheet" | null>(null);
  const toggleSettings = (presentation: "popover" | "sheet") =>
    setSettings((open) => (open === null ? presentation : null));
  const closeSettings = useCallback(() => setSettings(null), []);
  const [focusInside, setFocusInside] = useState(false);
  const [pointerOnControls, setPointerOnControls] = useState(false);
  const [theater, toggleTheater] = useTheater(theaterDefault);
  const fullscreen = useFullscreen(frameRef);
  const intent = usePlayerState(engine, (s) => s.media.intent);
  const status = usePlayerState(engine, (s) => s.media.status);
  const loadedVideoId = usePlayerState(engine, (s) => s.plan?.videoId);
  const scrubbing = usePlayerState(engine, (s) => s.scrubbing);
  const playing = intent === "play" && status !== "ended";
  const { idle, wake, sleep } = useIdle(
    !playing ||
      settings !== null ||
      focusInside ||
      pointerOnControls ||
      scrubbing,
  );
  // A press on the picture that closes the settings menu does nothing else.
  const dismissingMenu = useRef(false);
  const { feedback, flashBezel, flashNotice, flashSeek } = usePlayerFeedback();

  // `?t=` and `?source=` only shape the first load of a video; a new `?t=`
  // on the same video seeks instead (below), so they are read from a ref.
  const firstLoad = useRef({ startParam, override });
  firstLoad.current = { startParam, override };

  // Start this video unless the engine is already playing it, so coming
  // back to the page keeps playback going instead of restarting it.
  useEffect(() => {
    if (!engine) return;
    const current = engine.store.getState().plan;
    if (current?.videoId === plan.videoId && current.purpose === "watch") {
      return;
    }
    engine.load(plan, {
      startAt: initialPosition({
        isLive: plan.isLive,
        startParam: firstLoad.current.startParam,
        resume: plan.resume,
      }),
      override: firstLoad.current.override,
    });
    // A queued video that starts playing has left the queue.
    watchQueue.remove(plan.videoId);
  }, [engine, plan]);

  // A timestamp link on the same video seeks in place. The value the page
  // opened with was already used as the start position above.
  const appliedStart = useRef(startParam);
  useEffect(() => {
    if (startParam === appliedStart.current) return;
    appliedStart.current = startParam;
    if (!engine || startParam === null) return;
    if (engine.store.getState().plan?.videoId !== plan.videoId) return;
    engine.seek(startParam);
  }, [engine, startParam, plan.videoId]);

  // Leaving the page keeps the video playing: the mini player picks it up.
  const minimize = useCallback(() => {
    if (hasInAppHistory()) router.back();
    else router.push("/");
  }, [router]);

  // Another video replaces this one: it leaves the engine first, so it
  // doesn't carry on in the mini player while the next page loads.
  const playVideo = useCallback(
    (videoId: string) => {
      engine?.unload();
      router.push(`/watch/${videoId}`);
    },
    [engine, router],
  );
  const queue = useWatchQueue();
  const queuedNext = nextInQueue(queue, plan.videoId);
  const playQueuedNext = queuedNext
    ? () => playVideo(queuedNext.videoId)
    : undefined;

  const togglePlayWithFlash = () => {
    if (!engine) return;
    engine.togglePlay();
    flashBezel(
      engine.store.getState().media.intent === "play" ? "play" : "pause",
    );
  };

  const commandFeedback = (command: PlayerCommand) => {
    wake();
    if (!engine) return;
    const state = engine.store.getState();
    switch (command.type) {
      case "toggle-play":
        flashBezel(state.media.intent === "play" ? "play" : "pause");
        return;
      case "seek-by":
        flashSeek(command.seconds);
        return;
      case "toggle-mute":
        flashBezel(volumeGlyph(engine));
        return;
      case "volume-by":
        flashBezel(volumeGlyph(engine));
        flashNotice(
          state.muted ? "Muted" : `${Math.round(state.volume * 100)}%`,
        );
        return;
      case "rate-by":
        flashNotice(state.rate === 1 ? "Normal speed" : `${state.rate}×`);
        return;
      case "toggle-captions": {
        const track = state.plan?.captions.find(
          (caption) => caption.id === state.captionsId,
        );
        flashNotice(track ? `Captions: ${track.label}` : "Captions off");
        return;
      }
      default:
        return;
    }
  };

  usePlayerHotkeys(engine, {
    toggleFullscreen: fullscreen.toggle,
    toggleTheater,
    toggleMini: minimize,
    next: playQueuedNext,
    onCommand: commandFeedback,
  });

  const { boosting, handlers: pictureHandlers } = usePictureGestures(engine, {
    onClick: () => {
      if (dismissingMenu.current) return;
      togglePlayWithFlash();
      wake();
    },
    onDoubleClick: fullscreen.toggle,
    onTap: (outcome) => {
      if (dismissingMenu.current) return;
      if (outcome.type === "seek") {
        engine?.seekBy(outcome.seconds);
        flashSeek(outcome.seconds);
        sleep();
        return;
      }
      if (idle) wake();
      else sleep();
    },
    onBoostChange: (active) => {
      if (active) sleep();
    },
  });

  const controlsVisible = !idle;
  const active = loadedVideoId === plan.videoId;
  const ended =
    active &&
    status === "ended" &&
    showsEndScreen({
      isLive: plan.isLive,
      purpose: plan.purpose,
      inMini: false,
    });
  const showTitle = (fullscreen.active || theater) && !ended;
  const lift = controlsVisible ? "bar" : "rest";

  return (
    <section
      ref={frameRef}
      aria-label="Video player"
      data-theme="dark"
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") wake();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") sleep();
      }}
      // Only keyboard focus keeps the controls up: a clicked button keeps
      // focus too, and must not stop them from fading.
      onFocus={(event) =>
        setFocusInside(event.target.matches(":focus-visible"))
      }
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setFocusInside(false);
        }
      }}
      className={cn(
        // Clipped sideways only: the phone seek thumb hangs below the
        // picture's bottom edge, as on YouTube.
        "@container relative w-full overflow-x-clip bg-black text-white select-none [-webkit-touch-callout:none]",
        fullscreen.pseudo
          ? "fixed inset-0 z-[100] h-dvh"
          : fullscreen.active
            ? "h-full"
            : theater
              ? "h-dvh"
              : "aspect-video max-h-[calc(100dvh-96px)] max-md:sticky max-md:top-0 max-md:z-30",
        idle && "cursor-none",
      )}
    >
      <PlayerSurface
        engine={engine}
        slot="watch"
        className="absolute inset-0"
      />
      {!active && plan.poster ? (
        // biome-ignore lint/performance/noImgElement: upstream poster through the app's proxy, shown only until the engine takes over.
        <img
          src={plan.poster}
          alt=""
          className="absolute inset-0 size-full object-contain"
        />
      ) : null}

      <div
        aria-hidden="true"
        className="absolute inset-0 touch-manipulation"
        onPointerDownCapture={() => {
          dismissingMenu.current = settings !== null;
        }}
        {...pictureHandlers}
      />

      {/* Shades under the wide layout's title and controls. */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out @max-xl:hidden",
          controlsVisible ? "opacity-100" : "opacity-0",
        )}
      >
        <div className="absolute inset-x-0 top-0 h-[120px] bg-[linear-gradient(to_bottom,rgb(var(--scrim)/0.62),transparent)]" />
        <div className="absolute inset-x-0 bottom-0 h-[160px] bg-[linear-gradient(to_top,rgb(var(--scrim)/0.82),rgb(var(--scrim)/0.38)_52%,transparent)]" />
      </div>

      <CaptionOverlay engine={engine} lift={ended ? "rest" : lift} />
      {ended ? null : <SponsorOverlay engine={engine} lift={lift} />}
      {ended ? null : <StatusOverlay engine={engine} />}
      <Bezel bezel={feedback.bezel} />
      <SeekIndicator seek={feedback.seek} />

      {/* Phone layout. The seek line comes first so the buttons win where they overlap. */}
      {plan.isLive || ended ? null : (
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 z-20 @xl:hidden",
            !controlsVisible && "[&_*]:pointer-events-none!",
          )}
        >
          <ProgressBar
            engine={engine}
            variant="line"
            thumb={controlsVisible ? "shown" : "hover"}
          />
        </div>
      )}
      {ended ? null : (
        <CompactControls
          engine={engine}
          settingsOpen={settings === "sheet"}
          onToggleSettings={() => toggleSettings("sheet")}
          fullscreen={fullscreen.active}
          onToggleFullscreen={fullscreen.toggle}
          onNext={playQueuedNext}
          className={cn(
            "z-20 transition-opacity duration-200 ease-out @xl:hidden",
            controlsVisible
              ? "opacity-100"
              : "opacity-0 [&_*]:pointer-events-none!",
          )}
        />
      )}

      {ended && engine ? (
        <EndScreen engine={engine} plan={plan} playVideo={playVideo} />
      ) : null}

      {/* Top row: back (minimize on phones) and, in full screen and theater mode, the title. */}
      <div
        className={cn(
          // Only the buttons and links catch taps: the rest of the row lets
          // them through to the picture.
          "pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start gap-2 px-1 pt-1 transition-opacity duration-300 ease-out @xl:px-3 @xl:pt-3",
          controlsVisible
            ? "opacity-100 [&_a]:pointer-events-auto [&_button]:pointer-events-auto"
            : "opacity-0",
        )}
      >
        <PlayerButton
          label="Back"
          tip={null}
          onClick={minimize}
          className="@max-xl:hidden"
        >
          <GlyphBack />
        </PlayerButton>
        <PlayerButton
          label="Minimize"
          tip={null}
          onClick={minimize}
          className="@xl:hidden"
        >
          <GlyphMinimize />
        </PlayerButton>
        {showTitle ? (
          <div className="flex min-w-0 flex-col pt-2 @max-xl:hidden">
            <span className="truncate font-display text-[20px] leading-tight font-semibold">
              {plan.title}
            </span>
            {plan.channelName && plan.channelId ? (
              <Link
                href={`/channel/${plan.channelId}`}
                className="self-start truncate text-sm text-white/75 hover:text-white"
              >
                {plan.channelName}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {ended ? null : (
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 z-30 px-2 transition-opacity duration-300 ease-out @max-xl:hidden sm:px-3",
            controlsVisible ? "opacity-100" : "pointer-events-none opacity-0",
          )}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setPointerOnControls(true);
          }}
          onPointerLeave={() => setPointerOnControls(false)}
        >
          <ControlBar
            engine={engine}
            settingsOpen={settings === "popover"}
            onToggleSettings={() => toggleSettings("popover")}
            fullscreen={fullscreen.active}
            onToggleFullscreen={fullscreen.toggle}
            theater={{ active: theater, toggle: toggleTheater }}
            onMini={minimize}
            onNext={playQueuedNext}
          />
        </div>
      )}
      {settings === "popover" && !ended ? (
        <SettingsPanel
          engine={engine}
          presentation="popover"
          onClose={closeSettings}
        />
      ) : null}
      {settings === "sheet" ? (
        <SettingsPanel
          engine={engine}
          presentation="sheet"
          onClose={closeSettings}
        />
      ) : null}

      <TopNotice notice={feedback.notice} boosting={boosting} />
      {debug ? <DebugOverlay engine={engine} /> : null}
    </section>
  );
}
