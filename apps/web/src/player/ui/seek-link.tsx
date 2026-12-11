"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { usePlayerEngine } from "@/player/react/player-context";

/**
 * A timestamp or chapter on the watch page. A plain click seeks the player
 * in place; the `?t=` link still works for a new tab or a shared URL.
 */
export function SeekLink({
  videoId,
  seconds,
  className,
  children,
}: {
  videoId: string;
  seconds: number;
  className?: string;
  children: ReactNode;
}) {
  const engine = usePlayerEngine();

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (!engine || engine.store.getState().plan?.videoId !== videoId) return;
    event.preventDefault();
    // Play first: from the end screen, play restarts at 0, then the seek lands.
    engine.play();
    engine.seek(seconds);
    // On phones the player stays pinned at the top; elsewhere it may have
    // scrolled away, so bring it back into view.
    if (window.matchMedia("(min-width: 768px)").matches) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <Link
      href={`/watch/${videoId}?t=${Math.floor(seconds)}`}
      scroll={false}
      replace
      onClick={onClick}
      className={className}
    >
      {children}
    </Link>
  );
}
