/**
 * Playback status as the controls show it. Media elements report a stream
 * of low-level events; this reducer folds them, together with what the
 * viewer asked for, into one status so the UI never has to guess whether a
 * stall is buffering or a pause.
 */
export type MediaStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "buffering"
  | "ended"
  | "error";

export type MediaState = {
  status: MediaStatus;
  /** What the viewer (or autoplay) last asked for. */
  intent: "play" | "pause";
  seeking: boolean;
};

export type MediaEvent =
  | { type: "reset" }
  | { type: "load" }
  | { type: "play-requested" }
  | { type: "pause-requested" }
  | { type: "canplay" }
  | { type: "playing" }
  | { type: "pause" }
  | { type: "waiting" }
  | { type: "seeking" }
  | { type: "seeked" }
  | { type: "ended" }
  | { type: "error" };

export const INITIAL_MEDIA_STATE: MediaState = {
  status: "idle",
  intent: "pause",
  seeking: false,
};

export function reduceMediaState(
  state: MediaState,
  event: MediaEvent,
): MediaState {
  switch (event.type) {
    case "reset":
      return INITIAL_MEDIA_STATE;
    case "load":
      return { ...state, status: "loading", seeking: false };
    case "play-requested":
      return {
        ...state,
        intent: "play",
        status:
          state.status === "ended" || state.status === "paused"
            ? "buffering"
            : state.status,
      };
    case "pause-requested":
      return {
        ...state,
        intent: "pause",
        status: state.status === "buffering" ? "paused" : state.status,
      };
    case "canplay":
      if (state.status !== "loading") return state;
      return {
        ...state,
        status: state.intent === "play" ? "buffering" : "paused",
      };
    case "playing":
      return { ...state, status: "playing", intent: "play" };
    case "pause":
      if (state.status === "error" || state.status === "loading") {
        return { ...state, intent: "pause" };
      }
      return { ...state, status: "paused", intent: "pause" };
    case "waiting":
      if (state.intent !== "play" || state.status === "loading") return state;
      return { ...state, status: "buffering" };
    case "seeking":
      return {
        ...state,
        seeking: true,
        status: state.status === "ended" ? "paused" : state.status,
      };
    case "seeked":
      return { ...state, seeking: false };
    case "ended":
      return { ...state, status: "ended", intent: "pause", seeking: false };
    case "error":
      return { ...state, status: "error" };
  }
}

/** Whether to show the spinner. */
export function isBusy(state: MediaState): boolean {
  return (
    state.status === "loading" ||
    state.status === "buffering" ||
    (state.seeking && state.intent === "play")
  );
}
