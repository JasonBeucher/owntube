import { useVideoPlayer, type VideoPlayer } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StreamOption } from "@/lib/streams";

export type PlaybackState = {
  status: "idle" | "loading" | "ready" | "error";
  playing: boolean;
  /**
   * From ExoPlayer once the loaded stream has been ready, null before. Kept
   * through later buffering: upstream `isLive` flags stay set on finished
   * broadcasts, which would hide the seek bar on a VOD.
   */
  isLive: boolean | null;
  currentTime: number;
  duration: number;
};

type Callbacks = {
  onEnded?: () => void;
  /** The stream failed to load or decode; the caller picks another option. */
  onError?: () => void;
};

export type Playback = PlaybackState & {
  player: VideoPlayer;
  /** Latest position without waiting for a re-render. */
  timeRef: { current: number };
  load: (
    option: StreamOption,
    options?: { startAt?: number; autoplay?: boolean; loop?: boolean },
  ) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seekTo: (seconds: number) => void;
  setRate: (rate: number) => void;
};

/**
 * One ExoPlayer owns video, audio, buffering, seeks and playback speed.
 * The expo-video patch merges split HD tracks before they reach the player.
 */
export function usePlayback(callbacks: Callbacks = {}): Playback {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 0.5;
    p.bufferOptions = {
      preferredForwardBufferDuration: 30,
      minBufferForPlayback: 3,
      maxBufferBytes: 32 * 1024 * 1024,
    };
  });
  // expo-video's `loop` getter touches ExoPlayer off the main thread and
  // throws, so the value is mirrored here.
  const loopRef = useRef(false);
  // ExoPlayer ignores play() once the stream has ended.
  const endedRef = useRef(false);
  const timeRef = useRef(0);
  const [state, setState] = useState<PlaybackState>({
    status: "idle",
    playing: false,
    isLive: null,
    currentTime: 0,
    duration: 0,
  });

  useEffect(() => {
    const subscriptions = [
      player.addListener("statusChange", ({ status }) => {
        if (status === "error") {
          setState((s) => ({ ...s, status: "error", playing: false }));
          callbacksRef.current.onError?.();
          return;
        }
        setState((s) => ({
          ...s,
          status:
            status === "readyToPlay"
              ? "ready"
              : status === "loading"
                ? "loading"
                : s.status,
          isLive: status === "readyToPlay" ? player.isLive : s.isLive,
          duration: player.duration > 0 ? player.duration : s.duration,
        }));
      }),
      player.addListener("playingChange", ({ isPlaying }) => {
        setState((s) => ({ ...s, playing: isPlaying }));
      }),
      player.addListener("timeUpdate", ({ currentTime }) => {
        timeRef.current = currentTime;
        setState((s) => ({
          ...s,
          currentTime,
          duration: player.duration > 0 ? player.duration : s.duration,
        }));
      }),
      player.addListener("playToEnd", () => {
        if (loopRef.current) return;
        endedRef.current = true;
        callbacksRef.current.onEnded?.();
      }),
    ];
    return () => {
      for (const subscription of subscriptions) subscription.remove();
    };
  }, [player]);

  const load = useCallback<Playback["load"]>(
    (option, { startAt = 0, autoplay = true, loop = false } = {}) => {
      loopRef.current = loop;
      endedRef.current = false;
      player.loop = loop;
      player.replace({
        uri: option.url,
        audioUri: option.kind === "split" ? option.audioUrl : undefined,
        mimeType: option.kind === "auto" ? option.mimeType : undefined,
      });
      if (startAt > 0) {
        player.currentTime = startAt;
      }
      timeRef.current = startAt;
      setState((s) => ({
        ...s,
        status: "loading",
        isLive: null,
        currentTime: startAt,
        duration: 0,
      }));
      if (autoplay) {
        player.play();
      }
    },
    [player],
  );

  const play = useCallback(() => {
    if (endedRef.current) {
      endedRef.current = false;
      timeRef.current = 0;
      setState((s) => ({ ...s, currentTime: 0 }));
      player.replay();
      return;
    }
    player.play();
  }, [player]);

  const pause = useCallback(() => {
    player.pause();
  }, [player]);

  const toggle = useCallback(() => {
    if (player.playing) pause();
    else play();
  }, [player, play, pause]);

  const seekTo = useCallback(
    (seconds: number) => {
      const duration = player.duration;
      const target = Math.max(
        0,
        duration > 0 ? Math.min(seconds, duration - 0.5) : seconds,
      );
      player.currentTime = target;
      endedRef.current = false;
      timeRef.current = target;
      setState((s) => ({ ...s, currentTime: target }));
    },
    [player],
  );

  const setRate = useCallback(
    (rate: number) => {
      player.playbackRate = rate;
    },
    [player],
  );

  return {
    ...state,
    player,
    timeRef,
    load,
    play,
    pause,
    toggle,
    seekTo,
    setRate,
  };
}
