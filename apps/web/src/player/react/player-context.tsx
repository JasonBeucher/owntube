"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { cn } from "@/lib/utils";
import {
  createPlayerEngine,
  type EngineState,
  IDLE_ENGINE_STATE,
  type PlayerEngine,
  type SlotName,
} from "@/player/engine/create-player-engine";
import { browserEngineDeps, playerApi } from "@/player/react/browser-deps";

let mainEngine: PlayerEngine | null = null;

/**
 * The app's one main player, created on first use in the browser and kept
 * for the life of the tab so its video survives navigation. A hidden 1×1
 * node holds the video while no surface shows it.
 */
function getMainEngine(): PlayerEngine {
  if (mainEngine) return mainEngine;
  const parking = document.createElement("div");
  parking.setAttribute("aria-hidden", "true");
  parking.style.cssText =
    "position:fixed;left:0;bottom:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;";
  document.body.append(parking);
  mainEngine = createPlayerEngine(
    browserEngineDeps({
      parking,
      mediaSession: "mediaSession" in navigator ? navigator.mediaSession : null,
      persistVolume: true,
    }),
  );
  return mainEngine;
}

const EngineContext = createContext<PlayerEngine | null>(null);
/** Read before the engine exists (server render, hydration). */
const idleStore = createStore<EngineState>(() => IDLE_ENGINE_STATE);

export function PlayerProvider({
  signedIn,
  children,
}: {
  signedIn: boolean;
  children: ReactNode;
}) {
  const [engine, setEngine] = useState<PlayerEngine | null>(null);

  useEffect(() => {
    setEngine(getMainEngine());
  }, []);

  useEffect(() => {
    if (!engine) return;
    // Only signed-in viewers have a history; reports are fire-and-forget.
    engine.setReporter(
      signedIn
        ? (report) => {
            playerApi()
              .history.upsertEvent.mutate(report)
              .catch(() => {});
          }
        : null,
    );
  }, [engine, signedIn]);

  return (
    <SignedInContext.Provider value={signedIn}>
      <EngineContext.Provider value={engine}>{children}</EngineContext.Provider>
    </SignedInContext.Provider>
  );
}

const SignedInContext = createContext(false);

/** Whether the viewer has an account, so player extras can ask for their history. */
export function useSignedIn(): boolean {
  return useContext(SignedInContext);
}

/** The main engine, or null until it exists after hydration. */
export function usePlayerEngine(): PlayerEngine | null {
  return useContext(EngineContext);
}

/**
 * Subscribes to part of an engine's state. Select primitives or stable
 * references: a new object on every read would re-render forever.
 */
export function usePlayerState<T>(
  engine: PlayerEngine | null,
  selector: (state: EngineState) => T,
): T {
  return useStore(engine?.store ?? idleStore, selector);
}

/**
 * Where a player's video shows. The engine moves its own `<video>` into
 * this box while it is the highest-priority surface on screen.
 */
export function PlayerSurface({
  engine,
  slot,
  className,
}: {
  engine: PlayerEngine | null;
  slot: SlotName;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!engine || !element) return;
    return engine.attachSurface(slot, element);
  }, [engine, slot]);
  return (
    <div
      ref={ref}
      data-player-surface={slot}
      className={cn("size-full overflow-hidden bg-black", className)}
    />
  );
}
