"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import type { QueueItem } from "@/player/core/watch-queue";
import { watchQueue } from "@/player/react/watch-queue";

/**
 * Plays a list in order: opens its first video and queues the rest right
 * after it, ahead of anything already queued. The end screen then moves
 * through the queue on its own.
 */
export function usePlayAll() {
  const router = useRouter();
  return useCallback(
    (items: readonly QueueItem[]) => {
      const [first, ...rest] = items;
      if (!first) return;
      // `playNext` puts a video at the front, so the rest go in backwards.
      for (const item of [...rest].reverse()) watchQueue.playNext(item);
      router.push(`/watch/${encodeURIComponent(first.videoId)}`);
    },
    [router],
  );
}
