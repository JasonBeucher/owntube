"use client";

import {
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BOOST_RATE,
  canBoost,
  classifyTap,
  HOLD_TO_BOOST_MS,
  PRESS_SLOP_PX,
  type TapOutcome,
  type TapStreak,
  tapZone,
} from "@/player/core/press-gestures";
import type { PlayerEngine } from "@/player/engine/create-player-engine";

/** A boost released this recently still owns the clicks that follow it. */
const AFTER_BOOST_MS = 500;

type Press = {
  pointerId: number;
  pointerType: string;
  x: number;
  y: number;
  timer: number | null;
  moved: boolean;
};

export type PictureGestureActions = {
  /** A mouse click on the picture. */
  onClick: () => void;
  /** A mouse double click on the picture. */
  onDoubleClick: () => void;
  /** A tap on a touch screen, already told apart from a double tap. */
  onTap: (outcome: TapOutcome) => void;
  /** The held press started or stopped speeding the video up. */
  onBoostChange: (boosting: boolean) => void;
};

/**
 * Presses on the picture: click, double click, tap and double tap, and a
 * press held while playing that runs the video at double speed until the
 * pointer lets go. The rate the viewer had comes back on release.
 */
export function usePictureGestures(
  engine: PlayerEngine | null,
  actions: PictureGestureActions,
) {
  const latest = useRef(actions);
  latest.current = actions;
  const press = useRef<Press | null>(null);
  const streak = useRef<TapStreak | null>(null);
  const restoreRate = useRef<number | null>(null);
  const boostEndedAt = useRef(0);
  const lastPointerType = useRef("mouse");
  const [boosting, setBoosting] = useState(false);

  const endBoost = useCallback(() => {
    if (restoreRate.current === null) return;
    engine?.setRate(restoreRate.current);
    restoreRate.current = null;
    boostEndedAt.current = performance.now();
    setBoosting(false);
    latest.current.onBoostChange(false);
  }, [engine]);

  // Leaving the page mid-press must not leave the video at double speed.
  useEffect(() => endBoost, [endBoost]);

  const clearPress = () => {
    const current = press.current;
    if (current?.timer != null) window.clearTimeout(current.timer);
    press.current = null;
    return current;
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    lastPointerType.current = event.pointerType;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (press.current) return;
    const state = engine?.store.getState();
    const playing =
      state?.media.intent === "play" && state.media.status !== "ended";
    const isLive = state?.plan?.isLive ?? false;
    const timer =
      engine && canBoost({ playing, isLive })
        ? window.setTimeout(() => {
            const current = press.current;
            if (!current) return;
            current.timer = null;
            restoreRate.current = engine.store.getState().rate;
            engine.setRate(BOOST_RATE);
            setBoosting(true);
            latest.current.onBoostChange(true);
          }, HOLD_TO_BOOST_MS)
        : null;
    press.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      x: event.clientX,
      y: event.clientY,
      timer,
      moved: false,
    };
    if (event.pointerType === "mouse") {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = press.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved || restoreRate.current !== null) return;
    const distance = Math.hypot(
      event.clientX - current.x,
      event.clientY - current.y,
    );
    if (distance <= PRESS_SLOP_PX) return;
    current.moved = true;
    if (current.timer !== null) {
      window.clearTimeout(current.timer);
      current.timer = null;
    }
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (press.current?.pointerId !== event.pointerId) return;
    const current = clearPress();
    if (!current) return;
    if (restoreRate.current !== null) {
      endBoost();
      return;
    }
    if (current.moved) return;
    if (current.pointerType === "mouse") {
      if (performance.now() - boostEndedAt.current > AFTER_BOOST_MS) {
        latest.current.onClick();
      }
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction =
      rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5;
    const isLive = engine?.store.getState().plan?.isLive ?? false;
    const result = classifyTap(
      streak.current,
      { at: event.timeStamp, zone: tapZone(fraction) },
      { canSeek: engine !== null && !isLive },
    );
    streak.current = result.streak;
    latest.current.onTap(result.outcome);
  };

  const onPointerCancel = () => {
    clearPress();
    endBoost();
  };

  const onDoubleClick = () => {
    // Touch browsers report a double tap as a double click too.
    if (lastPointerType.current !== "mouse") return;
    if (performance.now() - boostEndedAt.current <= AFTER_BOOST_MS) return;
    latest.current.onDoubleClick();
  };

  // A long press on a touch screen would otherwise open the system menu.
  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    if (restoreRate.current !== null || lastPointerType.current !== "mouse") {
      event.preventDefault();
    }
  };

  return {
    boosting,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onDoubleClick,
      onContextMenu,
    },
  };
}
