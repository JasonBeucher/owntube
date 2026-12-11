"use client";

import { cn } from "@/lib/utils";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { PlayerSurface } from "@/player/react/player-context";

/**
 * The card's preview over its still: transparent while the video loads,
 * fading in once frames move, cropped like the still.
 */
export function HoverPreview({
  engine,
  showing,
}: {
  engine: PlayerEngine | null;
  showing: boolean;
}) {
  if (!engine) return null;
  return (
    <PlayerSurface
      engine={engine}
      slot="preview"
      className={cn(
        "pointer-events-none absolute inset-0 bg-transparent opacity-0 transition-opacity duration-300 motion-reduce:transition-none [&_video]:object-cover",
        showing && "opacity-100",
      )}
    />
  );
}
