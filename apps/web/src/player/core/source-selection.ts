import type { SourceCandidate } from "@/server/playback/plan.types";

/** What the browser can do, sampled once on the client. */
export type PlaybackEnvironment = {
  /** Media Source Extensions (or Managed Media Source), needed by hls.js. */
  supportsMse: boolean;
  /** `<video>` plays `.m3u8` itself (Safari). */
  nativeHls: boolean;
  /**
   * iOS blocks a second unmuted media element, so split video + audio
   * plays silent or stalls there.
   */
  isIos: boolean;
};

export type SourceKind = SourceCandidate["kind"];

/** How the engine attaches a candidate to its `<video>`. */
export type AdapterKind = "hls" | "native" | "split";

export function adapterFor(
  candidate: SourceCandidate,
  env: PlaybackEnvironment,
): AdapterKind {
  if (candidate.kind === "split") return "split";
  if (candidate.kind === "muxed") return "native";
  // iOS plays HLS natively and more reliably than through Managed Media Source.
  return env.supportsMse && !env.isIos ? "hls" : "native";
}

function playable(candidate: SourceCandidate, env: PlaybackEnvironment) {
  if (candidate.kind === "hls") return env.supportsMse || env.nativeHls;
  return true;
}

/**
 * Candidates this browser can play, in fallback order. On iOS split pairs
 * move to the end: they only play there once everything else has failed.
 */
export function usableCandidates(
  candidates: readonly SourceCandidate[],
  env: PlaybackEnvironment,
): SourceCandidate[] {
  const usable = candidates.filter((candidate) => playable(candidate, env));
  if (!env.isIos) return usable;
  return [
    ...usable.filter((candidate) => candidate.kind !== "split"),
    ...usable.filter((candidate) => candidate.kind === "split"),
  ];
}

export type ProgressiveCandidate = Exclude<SourceCandidate, { kind: "hls" }>;

export function isProgressive(
  candidate: SourceCandidate,
): candidate is ProgressiveCandidate {
  return candidate.kind !== "hls";
}

/**
 * Progressive candidate closest to a height: the tallest at or below it,
 * else the shortest above it. A null height means "best available".
 */
export function closestProgressive(
  candidates: readonly SourceCandidate[],
  height: number | null,
): ProgressiveCandidate | null {
  const progressive = candidates.filter(isProgressive);
  if (height === null) return progressive[0] ?? null;
  const atOrBelow = progressive
    .filter((candidate) => (candidate.height ?? 0) <= height)
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
  if (atOrBelow[0]) return atOrBelow[0];
  const above = [...progressive].sort(
    (a, b) =>
      (a.height ?? Number.POSITIVE_INFINITY) -
      (b.height ?? Number.POSITIVE_INFINITY),
  );
  return above[0] ?? null;
}

/**
 * The candidate to start with. A `?source=` override (debugging) wins when
 * such a source exists; then the plan's preferred candidate, unless this
 * browser can't use it; then the first usable one.
 */
export function selectInitialCandidate(input: {
  candidates: readonly SourceCandidate[];
  preferredCandidateId: string;
  preferredHeight: number | null;
  env: PlaybackEnvironment;
  override?: SourceKind | null;
}): SourceCandidate | null {
  const usable = usableCandidates(input.candidates, input.env);
  if (input.override) {
    const ofKind = usable.filter(
      (candidate) => candidate.kind === input.override,
    );
    const forced =
      input.override === "hls"
        ? ofKind[0]
        : closestProgressive(ofKind, input.preferredHeight);
    if (forced) return forced;
  }
  const preferred = usable.find(
    (candidate) => candidate.id === input.preferredCandidateId,
  );
  const deprioritized = input.env.isIos && preferred?.kind === "split";
  if (preferred && !deprioritized) return preferred;
  if (deprioritized) {
    const hls = usable.find((candidate) => candidate.kind === "hls");
    if (hls) return hls;
    const muxed = closestProgressive(
      usable.filter((candidate) => candidate.kind === "muxed"),
      input.preferredHeight,
    );
    if (muxed) return muxed;
  }
  return usable[0] ?? null;
}
