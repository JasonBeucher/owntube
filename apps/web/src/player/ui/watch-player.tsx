"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { IconChevronDown, IconChevronLeft } from "@/components/ui/icons";
import { hasInAppHistory } from "@/lib/in-app-navigation";
import { cn } from "@/lib/utils";
import { showsEndScreen } from "@/player/core/autoplay-next";
import { initialPosition } from "@/player/core/resume";
import type { SourceKind } from "@/player/core/source-selection";
import { nextInQueue } from "@/player/core/watch-queue";
import {
  PlayerSurface,
  usePlayerEngine,
  usePlayerState,
} from "@/player/react/player-context";
import { useFullscreen } from "@/player/react/use-fullscreen";
import { useIdle } from "@/player/react/use-idle";
import { usePlayerHotkeys } from "@/player/react/use-player-hotkeys";
import { useTheater } from "@/player/react/use-theater";
import { useWatchQueue, watchQueue } from "@/player/react/watch-queue";
import { CompactControls, ControlBar } from "@/player/ui/control-bar";
import { EndScreen } from "@/player/ui/end-screen";
import {
  CaptionOverlay,
  DebugOverlay,
  SponsorOverlay,
  StatusOverlay,
} from "@/player/ui/overlays";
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

/**
 * The watch page player: full-bleed, controls in a floating glass bar that
 * fades after three seconds of stillness, title over the top edge. A player
 * narrower than 576 px, a phone held upright, gets the compact layout.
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
  // The glass bar opens the settings as a panel above it, the phone layout
  // as a bottom sheet.
  const [settings, setSettings] = useState<"popover" | "sheet" | null>(null);
  const toggleSettings = (presentation: "popover" | "sheet") =>
    setSettings((open) => (open === null ? presentation : null));
  const closeSettings = useCallback(() => setSettings(null), []);
  const [focusInside, setFocusInside] = useState(false);
  const [theater, toggleTheater] = useTheater(theaterDefault);
  const fullscreen = useFullscreen(frameRef);
  const intent = usePlayerState(engine, (s) => s.media.intent);
  const status = usePlayerState(engine, (s) => s.media.status);
  const loadedVideoId = usePlayerState(engine, (s) => s.plan?.videoId);
  const playing = intent === "play" && status !== "ended";
  const { idle, wake, sleep } = useIdle(
    !playing || settings !== null || focusInside,
  );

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

  usePlayerHotkeys(engine, {
    toggleFullscreen: fullscreen.toggle,
    toggleTheater,
    toggleMini: minimize,
    next: playQueuedNext,
    onCommand: wake,
  });

  const onSurfacePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") {
      engine?.togglePlay();
      wake();
      return;
    }
    // On touch, a tap shows or hides the controls; the buttons do the rest.
    if (idle) wake();
    else sleep();
  };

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

  return (
    <section
      ref={frameRef}
      aria-label="Video player"
      data-theme="dark"
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") wake();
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
        "@container relative w-full overflow-hidden bg-black text-white select-none",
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
        className="absolute inset-0"
        onPointerUp={onSurfacePointerUp}
        onDoubleClick={fullscreen.toggle}
      />

      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(10_12_17/0.75)_0%,rgb(10_12_17/0)_22%,rgb(10_12_17/0)_70%,rgb(10_12_17/0.7)_100%)] transition-opacity duration-300",
          controlsVisible ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        className={cn(
          // Only the buttons and links catch taps: the rest of the row lets
          // them through to the picture.
          "pointer-events-none absolute inset-x-3 top-3 z-30 flex items-center gap-4 transition-opacity duration-300 sm:inset-x-8 sm:top-6",
          controlsVisible
            ? "opacity-100 [&_a]:pointer-events-auto [&_button]:pointer-events-auto"
            : "opacity-0",
        )}
      >
        <button
          type="button"
          onClick={minimize}
          aria-label="Back"
          className="glass grid size-12 shrink-0 place-items-center rounded-full border border-white/12 text-white hover:bg-black/60 max-md:hidden"
        >
          <IconChevronLeft size={22} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          onClick={minimize}
          aria-label="Minimize"
          className="grid size-11 shrink-0 place-items-center rounded-full text-white md:hidden"
        >
          <IconChevronDown size={26} strokeWidth={2.5} />
        </button>
        <div
          className={cn(
            "min-w-0 flex-col gap-0.5",
            ended
              ? "hidden"
              : fullscreen.active || theater
                ? "flex"
                : "hidden lg:flex",
          )}
        >
          <span className="truncate font-display text-[20px] font-bold">
            {plan.title}
          </span>
          {plan.channelName && plan.channelId ? (
            <Link
              href={`/channel/${plan.channelId}`}
              className="truncate text-sm text-fg-2 hover:text-white"
            >
              {plan.channelName}
            </Link>
          ) : null}
        </div>
      </div>

      {ended ? null : <StatusOverlay engine={engine} />}
      <CaptionOverlay engine={engine} raised={controlsVisible} />
      {ended ? null : (
        <SponsorOverlay engine={engine} raised={controlsVisible} />
      )}

      <div
        className={cn(
          "absolute inset-x-2 bottom-2 transition-opacity duration-300 @max-xl:hidden sm:inset-x-8 sm:bottom-7",
          controlsVisible ? "opacity-100" : "pointer-events-none opacity-0",
        )}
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
        {settings === "popover" ? (
          <SettingsPanel
            engine={engine}
            presentation="popover"
            onClose={closeSettings}
          />
        ) : null}
      </div>
      {/* The end screen has its own buttons; the back button stays above it. */}
      {ended ? null : (
        <CompactControls
          engine={engine}
          settingsOpen={settings === "sheet"}
          onToggleSettings={() => toggleSettings("sheet")}
          fullscreen={fullscreen.active}
          onToggleFullscreen={fullscreen.toggle}
          className={cn(
            "z-30 transition-opacity duration-300 @xl:hidden",
            controlsVisible
              ? "opacity-100"
              : "opacity-0 [&_*]:pointer-events-none!",
          )}
        />
      )}
      {settings === "sheet" ? (
        <SettingsPanel
          engine={engine}
          presentation="sheet"
          onClose={closeSettings}
        />
      ) : null}

      {ended && engine ? (
        <EndScreen engine={engine} plan={plan} playVideo={playVideo} />
      ) : null}
      {debug ? <DebugOverlay engine={engine} /> : null}
    </section>
  );
}
