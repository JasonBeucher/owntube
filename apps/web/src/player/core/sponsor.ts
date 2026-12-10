import {
  categoryLabel,
  type SponsorBlockSegment,
  seekTargetAfterSegment,
  segmentAtTime,
} from "@/lib/sponsorblock";
import type { SponsorBlockPrefs } from "@/lib/sponsorblock-prefs";

/** What the player should do with the segment under the playhead. */
export type SponsorAction =
  | { type: "none" }
  | { type: "skip"; segment: SponsorBlockSegment; seekTo: number }
  /** Offer a "Skip" button instead of jumping on the viewer's behalf. */
  | { type: "offer"; segment: SponsorBlockSegment; seekTo: number };

/**
 * Each segment is skipped automatically once per video. Coming back into a
 * segment already skipped means the viewer wants to see it, so the player
 * only offers the skip from then on; with auto-skip off, it always offers.
 */
export function sponsorAction(input: {
  time: number;
  paused: boolean;
  scrubbing: boolean;
  segments: readonly SponsorBlockSegment[];
  prefs: SponsorBlockPrefs;
  skipped: ReadonlySet<string>;
}): SponsorAction {
  if (!input.prefs.enabled || input.scrubbing) return { type: "none" };
  const segment = segmentAtTime(input.segments, input.time);
  if (!segment) return { type: "none" };
  const seekTo = seekTargetAfterSegment(segment);
  if (
    input.prefs.autoSkip &&
    !input.paused &&
    !input.skipped.has(segment.uuid)
  ) {
    return { type: "skip", segment, seekTo };
  }
  return { type: "offer", segment, seekTo };
}

/** Label for the skip button and the toast after an automatic skip. */
export function sponsorLabel(segment: SponsorBlockSegment): string {
  return categoryLabel(segment.category).replace(/\s*\(.*\)$/, "");
}

export type SponsorMarker = {
  uuid: string;
  category: SponsorBlockSegment["category"];
  /** 0..1 along the progress bar. */
  start: number;
  width: number;
};

/** Segments as spans of the progress bar; nothing until the length is known. */
export function sponsorMarkers(
  segments: readonly SponsorBlockSegment[],
  durationSeconds: number,
): SponsorMarker[] {
  if (!(durationSeconds > 0)) return [];
  return segments.flatMap((segment) => {
    const start = Math.max(0, segment.startSeconds) / durationSeconds;
    const end = Math.min(durationSeconds, segment.endSeconds) / durationSeconds;
    if (end <= start) return [];
    return [
      {
        uuid: segment.uuid,
        category: segment.category,
        start,
        width: end - start,
      },
    ];
  });
}
