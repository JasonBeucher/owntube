import {
  applyCompanionAudioSync,
  companionAudioSyncThresholds,
} from "@/lib/companion-audio-sync";
import {
  detachSource,
  failureFromMediaError,
} from "@/player/engine/adapters/native";
import type {
  AdapterCallbacks,
  AttachedSource,
} from "@/player/engine/adapters/types";
import type { AudioOption } from "@/server/playback/plan.types";

/** No first frame this long after play means the pair is stuck. */
export const SPLIT_START_TIMEOUT_MS = 7_000;

/** HAVE_CURRENT_DATA, spelled out for environments without the constant. */
const HAVE_CURRENT_DATA = 2;

type Timers = {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
};

/**
 * A video-only stream on the engine's `<video>` with its audio on a
 * companion `<audio>`. The audio follows the video: it waits while the
 * video buffers or seeks, starts only once a frame is painted, and drift
 * is corrected with small rate nudges (a jump on playing audio clicks).
 */
export function attachSplit(
  video: HTMLVideoElement,
  audio: HTMLAudioElement,
  source: { video: string; audio: AudioOption[]; defaultAudioId: string },
  callbacks: AdapterCallbacks,
  timers: Timers,
): AttachedSource {
  let audioId =
    source.audio.find((option) => option.id === source.defaultAudioId)?.id ??
    source.audio[0]?.id ??
    null;
  let stalled = false;
  let painted = false;
  let startTimer: unknown = null;
  let driftTimer: unknown = null;

  const canDriveAudio = () =>
    !stalled &&
    painted &&
    !video.paused &&
    !video.seeking &&
    video.readyState >= HAVE_CURRENT_DATA &&
    audio.readyState >= HAVE_CURRENT_DATA;

  // Snapping `currentTime` on paused audio is silent; on playing audio it
  // clicks. Hard-align when (re)starting, soft-correct once audible.
  const resumeAudio = () => {
    if (!canDriveAudio()) return;
    if (audio.paused) {
      applyCompanionAudioSync(video, audio, { force: true });
      audio.play().catch(() => {});
      return;
    }
    applyCompanionAudioSync(video, audio);
  };

  const stopDriftTimer = () => {
    if (driftTimer !== null) timers.clearInterval(driftTimer);
    driftTimer = null;
  };
  const startDriftTimer = () => {
    stopDriftTimer();
    const { recoveryIntervalMs } = companionAudioSyncThresholds(
      video.playbackRate,
    );
    driftTimer = timers.setInterval(resumeAudio, recoveryIntervalMs);
  };
  const stopStartTimer = () => {
    if (startTimer !== null) timers.clearTimeout(startTimer);
    startTimer = null;
  };

  const onPlay = () => {
    // Keep the audio quiet until the video actually paints, or it would
    // loop audibly while the video buffers.
    if (!painted) audio.pause();
    startDriftTimer();
    stopStartTimer();
    if (painted) return;
    startTimer = timers.setTimeout(() => {
      if (!painted && !video.paused) {
        callbacks.onFailure("stalled", "split: no first frame");
      }
    }, SPLIT_START_TIMEOUT_MS);
  };
  const onPlaying = () => {
    stalled = false;
    painted = true;
    stopStartTimer();
    startDriftTimer();
    resumeAudio();
  };
  const pauseAudio = () => audio.pause();
  const onWaiting = () => {
    stalled = true;
    audio.pause();
  };
  const onRate = () => {
    audio.playbackRate = video.playbackRate;
    if (canDriveAudio()) {
      applyCompanionAudioSync(video, audio, { force: true });
      startDriftTimer();
    }
  };
  // Turning the sound on brings the audio in at once, not at the next
  // drift check.
  const onAudioVolume = () => {
    if (!audio.muted) resumeAudio();
  };
  const onVideoError = () => {
    const failure = failureFromMediaError(video);
    if (failure) callbacks.onFailure(failure, video.error?.message || "video");
  };
  const onAudioError = () => {
    const failure = failureFromMediaError(audio);
    if (failure) callbacks.onFailure(failure, audio.error?.message || "audio");
  };

  const videoListeners: [string, () => void][] = [
    ["play", onPlay],
    ["playing", onPlaying],
    ["pause", pauseAudio],
    ["waiting", onWaiting],
    // Silent while the video fetches the seek target, realigned on seeked.
    ["seeking", pauseAudio],
    ["seeked", resumeAudio],
    ["ratechange", onRate],
    ["ended", pauseAudio],
    ["error", onVideoError],
  ];
  for (const [type, listener] of videoListeners) {
    video.addEventListener(type, listener);
  }
  audio.addEventListener("error", onAudioError);
  audio.addEventListener("volumechange", onAudioVolume);

  const loadAudio = () => {
    const option = source.audio.find((candidate) => candidate.id === audioId);
    if (!option) return;
    audio.preservesPitch = true;
    audio.src = option.src;
    audio.load();
  };

  // The video track carries no sound; muting it keeps autoplay policies happy.
  video.muted = true;
  video.src = source.video;
  video.load();
  loadAudio();
  callbacks.onLevels([], -1);
  callbacks.onAudioTracks(
    source.audio.map(({ id, label }) => ({ id, label })),
    audioId,
  );

  return {
    kind: "split",
    audible: audio,
    play: () => {
      // Called from the viewer's gesture: starting the audio here unlocks it
      // (iOS, Safari), and it pauses again until the video paints.
      const unlock = audio.play().then(
        () => {
          if (!painted) audio.pause();
        },
        (error: unknown) => {
          // Browsers refuse even a muted <audio> before the viewer's first
          // click. Muted, nothing is lost: the picture plays on and the audio
          // joins once the sound is turned on. Audible, the picture would
          // play in silence: stop it too and let the refusal reach the
          // engine, which waits for a click that unlocks both.
          if (audio.muted) return;
          if ((error as { name?: string } | null)?.name === "NotAllowedError") {
            video.pause();
            throw error;
          }
        },
      );
      return Promise.all([video.play(), unlock]).then(() => {});
    },
    setLevel: () => {},
    selectAudio: (id) => {
      if (id === audioId) return;
      audioId = id;
      audio.pause();
      loadAudio();
      callbacks.onAudioTracks(
        source.audio.map(({ id: optionId, label }) => ({
          id: optionId,
          label,
        })),
        audioId,
      );
      const onReady = () => {
        audio.removeEventListener("canplay", onReady);
        resumeAudio();
      };
      audio.addEventListener("canplay", onReady);
    },
    liveEdge: () => null,
    debug: () => ({
      adapter: "split",
      drift: (audio.currentTime - video.currentTime).toFixed(3),
      audioRate: audio.playbackRate.toFixed(3),
    }),
    destroy: () => {
      stopStartTimer();
      stopDriftTimer();
      for (const [type, listener] of videoListeners) {
        video.removeEventListener(type, listener);
      }
      audio.removeEventListener("error", onAudioError);
      audio.removeEventListener("volumechange", onAudioVolume);
      audio.pause();
      detachSource(audio);
      video.muted = false;
      detachSource(video);
    },
  };
}
