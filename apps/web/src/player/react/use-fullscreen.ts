"use client";

import { type RefObject, useCallback, useEffect, useState } from "react";

/**
 * Fullscreen for the player frame. iPhone Safari has no element fullscreen,
 * so there the frame covers the viewport itself ("pseudo" fullscreen) and
 * keeps the app's own controls instead of the system player.
 */
export function useFullscreen(target: RefObject<HTMLElement | null>): {
  active: boolean;
  pseudo: boolean;
  toggle: () => void;
} {
  const [native, setNative] = useState(false);
  const [pseudo, setPseudo] = useState(false);

  useEffect(() => {
    const update = () =>
      setNative(
        document.fullscreenElement !== null &&
          document.fullscreenElement === target.current,
      );
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, [target]);

  useEffect(() => {
    if (!pseudo) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPseudo(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [pseudo]);

  const toggle = useCallback(() => {
    const element = target.current;
    if (!element) return;
    if (pseudo) {
      setPseudo(false);
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    if (typeof element.requestFullscreen === "function") {
      element.requestFullscreen().catch(() => setPseudo(true));
      return;
    }
    setPseudo(true);
  }, [target, pseudo]);

  return { active: native || pseudo, pseudo, toggle };
}
