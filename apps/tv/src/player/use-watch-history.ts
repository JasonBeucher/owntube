import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { invalidate } from "@/lib/query";
import {
  createPlayClock,
  historyProgress,
  playedSeconds,
} from "@/lib/watch-progress";

const SAVE_INTERVAL_MS = 20_000;
const MIN_PLAYED_SECONDS = 5;

export type HistoryVideo = {
  videoId: string;
  channelId?: string;
  title?: string;
  channelName?: string;
  durationSeconds?: number;
};

/**
 * Records progress to history: `positionSeconds` feeds Continue watching and
 * resume, `durationWatched` (time actually playing) feeds the recommender.
 * Saved periodically while playing too, because TV apps get killed rather
 * than closed.
 */
export function useWatchHistory({
  video,
  timeRef,
  durationRef,
  playing,
  isLive = false,
  isShort = false,
}: {
  video: HistoryVideo | null;
  timeRef: { current: number };
  /** Player-measured length, for upstreams that report none. */
  durationRef?: { current: number };
  playing: boolean;
  isLive?: boolean;
  isShort?: boolean;
}) {
  const playingRef = useRef(playing);
  playingRef.current = playing;
  // Read at save time: the player confirms live-ness after the detail loads.
  const isLiveRef = useRef(isLive);
  isLiveRef.current = isLive;
  const sampleRef = useRef<((now: number, playing: boolean) => number) | null>(
    null,
  );

  useEffect(() => {
    if (!video?.channelId) return;
    const channelId = video.channelId;
    const sample = createPlayClock(Date.now(), playingRef.current);
    sampleRef.current = sample;
    let savedPlayedMs = 0;

    const save = () => {
      const playedMs = sample(Date.now(), playingRef.current);
      const played = playedSeconds(playedMs);
      if (played < MIN_PLAYED_SECONDS) return Promise.resolve();
      savedPlayedMs = playedMs;
      return api.history.upsertEvent
        .mutate({
          videoId: video.videoId,
          channelId,
          durationWatched: played,
          ...historyProgress({
            positionSeconds: timeRef.current,
            durationSeconds: video.durationSeconds || durationRef?.current || 0,
            isLive: isLiveRef.current,
          }),
          isShort,
          videoTitle: video.title || undefined,
          channelName: video.channelName || undefined,
        })
        .catch(() => undefined);
    };

    const timer = setInterval(() => {
      // Paused since the last save: nothing new to record.
      if (sample(Date.now(), playingRef.current) === savedPlayedMs) return;
      save();
    }, SAVE_INTERVAL_MS);
    return () => {
      sampleRef.current = null;
      clearInterval(timer);
      save().then(() => invalidate("history"));
    };
  }, [video, timeRef, durationRef, isShort]);

  // Starting or stopping playback closes the current stretch.
  useEffect(() => {
    sampleRef.current?.(Date.now(), playing);
  }, [playing]);
}
