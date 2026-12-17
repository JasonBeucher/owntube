import { DEFAULT_PLAYBACK_QUALITY } from "@/lib/default-playback-quality";
import { FILE_HLS_PATH } from "@/lib/file-hls";
import { sponsorBlockPrefsFromAppSettings } from "@/lib/sponsorblock-prefs";
import type { AppDb } from "@/server/db/client";
import { UpstreamAgeRestrictedError } from "@/server/errors/upstream-age-restricted";
import { UpstreamLiveUpcomingError } from "@/server/errors/upstream-live-upcoming";
import { prepareFileHls } from "@/server/playback/file-hls";
import { buildPlaybackPlan } from "@/server/playback/plan";
import type {
  PlaybackPlanResult,
  PlaybackPurpose,
} from "@/server/playback/plan.types";
import { latestResumeEntries } from "@/server/playback/resume";
import type { RequestOrigin } from "@/server/request-origin";
import { fetchVideoDetail } from "@/server/services/proxy";
import type {
  UpstreamPlaybackSource,
  VideoDetail,
} from "@/server/services/proxy.types";
import {
  type AppSettings,
  getUserProxyOverrides,
} from "@/server/settings/profile";

export type PlaybackRequest = {
  videoId: string;
  purpose: PlaybackPurpose;
  /** Skip the detail cache: a retry needs fresh signed stream URLs. */
  refresh?: boolean;
  /** Ask a specific upstream (live fallback, `?upstream=` on the watch page). */
  preferUpstream?: UpstreamPlaybackSource;
};

/**
 * Fetches a video and builds its playback plan. Returns the upstream detail as
 * well, so the watch page renders title and description from the same fetch.
 */
export async function loadPlayback(
  db: AppDb,
  request: PlaybackRequest,
  viewer: { userId: number; settings: AppSettings } | null,
  origin: RequestOrigin,
): Promise<{ detail: VideoDetail | null; result: PlaybackPlanResult }> {
  const overrides = getUserProxyOverrides(db, viewer?.userId ?? null);
  let detail: VideoDetail;
  try {
    detail = await fetchVideoDetail(
      db,
      {
        videoId: request.videoId,
        ...(request.preferUpstream
          ? { preferUpstream: request.preferUpstream }
          : {}),
      },
      overrides,
      {
        // The watch page always starts from fresh signed URLs; Shorts and
        // previews accept the short detail cache unless they are retrying.
        bypassDetailCache: request.purpose === "watch" || request.refresh,
        preferUpstream: request.preferUpstream,
      },
    );
  } catch (error) {
    if (error instanceof UpstreamLiveUpcomingError) {
      return {
        detail: null,
        result: {
          status: "upcoming",
          videoId: request.videoId,
          message: error.message,
        },
      };
    }
    if (error instanceof UpstreamAgeRestrictedError) {
      return {
        detail: null,
        result: {
          status: "age-restricted",
          videoId: request.videoId,
          message: error.message,
        },
      };
    }
    throw error;
  }

  if (detail.isUpcoming) {
    return {
      detail,
      result: {
        status: "upcoming",
        videoId: request.videoId,
        message:
          "This live stream has not started yet. Check back when it goes live.",
      },
    };
  }

  const settings = viewer?.settings;
  const resume =
    viewer && request.purpose === "watch"
      ? (latestResumeEntries(db, viewer.userId, [request.videoId]).get(
          request.videoId,
        ) ?? null)
      : null;

  const result = buildPlaybackPlan(detail, {
    purpose: request.purpose,
    appOrigin: origin.appOrigin,
    requestHost: origin.requestHost,
    defaultQuality:
      settings?.defaultPlaybackQuality ?? DEFAULT_PLAYBACK_QUALITY,
    sponsorBlock: sponsorBlockPrefsFromAppSettings(settings ?? {}),
    resume,
  });
  // A plan offering the app's own HLS is about to be played: its playlists
  // are written now rather than when the player asks.
  if (
    result.status === "ok" &&
    result.plan.candidates.some(
      (candidate) =>
        candidate.kind === "hls" && candidate.src.includes(`${FILE_HLS_PATH}?`),
    )
  ) {
    prepareFileHls(detail, result.plan.preferredHeight, origin);
  }
  return { detail, result };
}
