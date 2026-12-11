"use client";

import { useParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoCardSkeleton } from "@/components/ui/video-card";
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
      <div className="gutter mx-auto grid max-w-[1440px] gap-10 pt-5 md:pt-9 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-2/3 max-w-[640px]" />
          <Skeleton className="h-4 w-48" />
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="size-9 rounded-full md:size-11" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-9 w-64 rounded-full" />
          </div>
        </div>
        <div className="flex flex-col gap-6 max-lg:hidden">
          <Skeleton className="h-6 w-40" />
          <VideoCardSkeleton />
          <VideoCardSkeleton />
        </div>
      </div>
    </>
  );
}
