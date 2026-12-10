import {
  closestProgressive,
  isProgressive,
} from "@/player/core/source-selection";
import type { SourceCandidate } from "@/server/playback/plan.types";

/**
 * Why the current source stopped. `network` covers HTTP failures (often a
 * signed upstream URL that expired), `media` a decode or format error,
 * `stalled` the watchdog seeing no progress while the viewer wants to play.
 */
export type FailureKind = "network" | "media" | "stalled";

export type RecoveryDecision =
  /** Fetch a fresh plan (new signed URLs) and reload the same source in place. */
  | { type: "refresh-plan" }
  | { type: "switch"; candidate: SourceCandidate }
  | { type: "give-up" };

/**
 * Next step after a source fails, so playback recovers in place instead of
 * sending the viewer back to reload the page:
 *
 * 1. A network failure or stall first gets one fresh plan for the same source.
 * 2. A failing progressive source falls back to HLS when it hasn't been tried.
 * 3. Otherwise the closest untried progressive source at or below the
 *    current height, so a failing rung steps down rather than up.
 * 4. Then any untried HLS, and finally nothing.
 */
export function decideRecovery(input: {
  usable: readonly SourceCandidate[];
  current: SourceCandidate;
  failure: FailureKind;
  /** Candidate ids that already failed this session, including the current one. */
  tried: ReadonlySet<string>;
  planRefreshed: boolean;
  preferredHeight: number | null;
}): RecoveryDecision {
  if (input.failure !== "media" && !input.planRefreshed) {
    return { type: "refresh-plan" };
  }
  const remaining = input.usable.filter(
    (candidate) =>
      candidate.id !== input.current.id && !input.tried.has(candidate.id),
  );
  const hls = remaining.find((candidate) => candidate.kind === "hls");
  if (isProgressive(input.current) && hls) {
    return { type: "switch", candidate: hls };
  }

  const ceiling = isProgressive(input.current)
    ? (input.current.height ?? input.preferredHeight)
    : input.preferredHeight;
  const progressive = closestProgressive(remaining, ceiling);
  if (progressive) return { type: "switch", candidate: progressive };
  if (hls) return { type: "switch", candidate: hls };
  return { type: "give-up" };
}
