import type {
  PlaybackPlan,
  PlaybackPlanResult,
} from "@/server/playback/plan.types";

/** How long the pointer rests on a card before its preview starts. */
export const PREVIEW_DWELL_MS = 500;

const VIDEO_ID = /^[\w-]{11,20}$/;

/** Upcoming videos have nothing to show yet. */
export function canPreview(video: {
  videoId: string;
  isUpcoming?: boolean;
}): boolean {
  return !video.isUpcoming && VIDEO_ID.test(video.videoId);
}

/**
 * Only a mouse resting on a card starts a preview: a touch is a tap that
 * opens the video, and a viewer saving data gets the stills alone.
 */
export function hoverStartsPreview(
  pointerType: string,
  saveData: boolean,
): boolean {
  return pointerType === "mouse" && !saveData;
}

/** The plan a preview plays, or null when the server found nothing playable. */
export function previewPlan(result: PlaybackPlanResult): PlaybackPlan | null {
  if (result.status !== "ok") return null;
  return result.plan.candidates.length > 0 ? result.plan : null;
}
