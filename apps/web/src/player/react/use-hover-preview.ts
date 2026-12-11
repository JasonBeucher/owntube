"use client";

import {
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createStore } from "zustand/vanilla";
import {
  canPreview,
  hoverStartsPreview,
  PREVIEW_DWELL_MS,
  previewPlan,
} from "@/player/core/hover-preview";
import {
  createPlayerEngine,
  type EngineState,
  type PlayerEngine,
} from "@/player/engine/create-player-engine";
import { browserEngineDeps } from "@/player/react/browser-deps";
import { trpc } from "@/trpc/react";

/** Plans stay fresh this long, so hovering the same card again starts at once. */
const PLAN_STALE_MS = 5 * 60_000;

/** Which card the preview engine plays for; null when it is idle. */
const owner = createStore<{ card: string | null }>(() => ({ card: null }));

let shared: PlayerEngine | null = null;

function release(): void {
  owner.setState({ card: null });
  shared?.unload();
}

/**
 * One muted engine plays every card preview, so at most one runs at a
 * time. It is made on the first hover and stops when the tab is hidden.
 */
function previewEngine(): PlayerEngine {
  if (!shared) {
    shared = createPlayerEngine(browserEngineDeps());
    shared.setMuted(true);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") release();
    });
  }
  return shared;
}

function savingData(): boolean {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  return connection?.saveData === true;
}

/** Frames are moving, so the preview can replace the still without a black flash. */
function framesShowing(state: EngineState, videoId: string): boolean {
  return (
    state.plan?.videoId === videoId &&
    state.media.status === "playing" &&
    state.currentTime > 0
  );
}

/**
 * A muted preview of a card's video, started when the mouse rests on the
 * card and dropped when it leaves. Spread `handlers` on the card and show
 * `engine` in a preview surface; `showing` turns true once it plays.
 */
export function useHoverPreview(video: {
  videoId: string;
  isUpcoming?: boolean;
}) {
  const card = useId();
  const utils = trpc.useUtils();
  const timer = useRef<number | undefined>(undefined);
  const [showing, setShowing] = useState(false);
  const owns = useSyncExternalStore(
    owner.subscribe,
    () => owner.getState().card === card,
    () => false,
  );
  const enabled = canPreview(video);
  const { videoId } = video;

  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    if (owner.getState().card === card) release();
  }, [card]);

  const start = useCallback(async () => {
    const engine = previewEngine();
    engine.unload();
    owner.setState({ card });
    try {
      const result = await utils.playback.plan.fetch(
        { videoId, purpose: "preview" },
        { staleTime: PLAN_STALE_MS },
      );
      if (owner.getState().card !== card) return;
      const plan = previewPlan(result);
      // Upcoming or unplayable: the still stays.
      if (plan) engine.load(plan, { autoplay: true });
      else release();
    } catch {
      // The still stays; the next hover tries again.
      if (owner.getState().card === card) release();
    }
  }, [card, utils, videoId]);

  const onPointerEnter = useCallback(
    (event: PointerEvent) => {
      if (!enabled || !hoverStartsPreview(event.pointerType, savingData())) {
        return;
      }
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        void start();
      }, PREVIEW_DWELL_MS);
    },
    [enabled, start],
  );

  // A card that unmounts (the viewer clicked it, the list changed) lets go.
  useEffect(() => stop, [stop]);

  useEffect(() => {
    const engine = shared;
    if (!owns || !engine) {
      setShowing(false);
      return;
    }
    setShowing(framesShowing(engine.store.getState(), videoId));
    return engine.store.subscribe((state) => {
      setShowing(framesShowing(state, videoId));
    });
  }, [owns, videoId]);

  return {
    handlers: { onPointerEnter, onPointerLeave: stop },
    engine: owns ? shared : null,
    showing: owns && showing,
  };
}
