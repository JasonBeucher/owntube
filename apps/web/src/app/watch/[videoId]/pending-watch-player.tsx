"use client";

import { useParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayerEngine, usePlayerState } from "@/player/react/player-context";
import { WatchPlayer } from "@/player/ui/watch-player";

/**
 * Shown while the watch page loads. When the main player already has this
 * video (expanding the mini player), it takes the full frame at once from
 * the plan the engine holds; otherwise a placeholder holds the space.
 */
export function PendingWatchPlayer() {
  const { videoId } = useParams<{ videoId: string }>();
  const engine = usePlayerEngine();
  const plan = usePlayerState(engine, (s) => s.plan);

  return (
    <>
      {plan && plan.purpose === "watch" && plan.videoId === videoId ? (
        <WatchPlayer
          plan={plan}
          startParam={null}
          override={null}
          debug={false}
          theaterDefault={false}
        />
      ) : (
        <div className="grid aspect-video max-h-[calc(100dvh-96px)] w-full place-items-center bg-black">
          <span
            role="presentation"
            className="size-12 animate-spin rounded-full border-4 border-white/25 border-t-white"
          />
        </div>
      )}
      <div className="gutter mx-auto flex max-w-[1440px] flex-col gap-4 pt-5 md:pt-9">
        <Skeleton className="h-8 w-2/3 max-w-[640px]" />
        <Skeleton className="h-4 w-48" />
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
    </>
  );
}
