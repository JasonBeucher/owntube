import type { HlsLevel } from "@/player/core/quality";
import type { FailureKind } from "@/player/core/recovery";
import type { AdapterKind } from "@/player/core/source-selection";

/** A spoken-language track the viewer can switch to. */
export type AudioTrackOption = { id: string; label: string };

/** What an adapter reports back to the engine. */
export type AdapterCallbacks = {
  onFailure: (kind: FailureKind, detail: string) => void;
  onLevels: (levels: HlsLevel[], level: number) => void;
  /** Height Auto is playing right now. */
  onAutoHeight: (height: number | null) => void;
  onAudioTracks: (
    tracks: AudioTrackOption[],
    selectedId: string | null,
  ) => void;
};

/** A source attached to the engine's `<video>`. */
export type AttachedSource = {
  kind: AdapterKind;
  /** The element the viewer hears: the video, or the companion `<audio>` of a split pair. */
  audible: HTMLMediaElement;
  /**
   * Start playback. Called from the viewer's gesture when there is one, so
   * a split pair can unlock its companion audio in the same gesture.
   */
  play(): Promise<void>;
  setLevel(level: number): void;
  selectAudio(id: string): void;
  /** Live edge in media time, when the source is live. */
  liveEdge(): number | null;
  /** Numbers for the `?playerDebug=1` overlay. */
  debug(): Record<string, string | number>;
  destroy(): void;
};
