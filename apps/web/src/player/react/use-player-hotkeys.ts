"use client";

import { useEffect, useRef } from "react";
import { commandForKey, type PlayerCommand } from "@/player/core/hotkeys";
import type { PlayerEngine } from "@/player/engine/create-player-engine";

/** Keys typed into a field are text, never shortcuts. */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "range", "submit"].includes(
      target.type,
    );
  }
  return false;
}

/** Keys a focused control handles itself (a button's Space, a slider's arrows). */
function ownedByFocusedControl(event: KeyboardEvent): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (event.key === " " || event.key === "Enter") {
    return (
      target.closest("button, a, [role='menuitem'], [role='tab']") !== null
    );
  }
  if (event.key.startsWith("Arrow")) {
    return (
      target.closest("[role='slider'], [role='menu'], [role='tablist']") !==
      null
    );
  }
  return false;
}

export type HotkeyActions = {
  toggleFullscreen: () => void;
  toggleTheater: () => void;
  /** Absent where there is no mini player to go to. */
  toggleMini?: () => void;
  /** Absent while nothing is queued to play next. */
  next?: () => void;
  /** Called after every handled key, to bring the controls back. */
  onCommand: (command: PlayerCommand) => void;
};

/**
 * Page-wide player shortcuts while the watch page is open. The handler
 * reads the latest actions from a ref so re-renders don't re-bind it.
 */
export function usePlayerHotkeys(
  engine: PlayerEngine | null,
  actions: HotkeyActions,
  enabled = true,
): void {
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    if (!engine || !enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTextEntry(event.target)) return;
      if (ownedByFocusedControl(event)) return;
      const isLive = engine.store.getState().plan?.isLive ?? false;
      const command = commandForKey(event, { isLive });
      if (!command) return;
      event.preventDefault();
      run(engine, command, latest.current);
      latest.current.onCommand(command);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, enabled]);
}

function run(
  engine: PlayerEngine,
  command: PlayerCommand,
  actions: HotkeyActions,
) {
  switch (command.type) {
    case "toggle-play":
      return engine.togglePlay();
    case "seek-by":
      return engine.seekBy(command.seconds);
    case "seek-to-fraction":
      return engine.seekToFraction(command.fraction);
    case "volume-by":
      return engine.setVolume(engine.store.getState().volume + command.delta);
    case "toggle-mute":
      return engine.toggleMute();
    case "toggle-fullscreen":
      return actions.toggleFullscreen();
    case "toggle-theater":
      return actions.toggleTheater();
    case "toggle-captions":
      return engine.toggleCaptions();
    case "toggle-mini":
      return actions.toggleMini?.();
    case "rate-by":
      return engine.stepRate(command.delta);
    case "frame-step":
      return engine.frameStep(command.direction);
    case "next-video":
      return actions.next?.();
  }
}
