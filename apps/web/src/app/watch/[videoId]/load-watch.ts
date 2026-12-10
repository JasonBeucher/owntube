import { headers } from "next/headers";
import { cache } from "react";
import { getDb } from "@/server/db/client";
import { loadPlayback } from "@/server/playback/load-plan";
import { requestOriginFromHeaders } from "@/server/request-origin";
import type { UpstreamPlaybackSource } from "@/server/services/proxy.types";
import { getViewer } from "@/server/viewer";

/** YouTube ids are 11 characters; the proxies accept up to 20. */
export const VIDEO_ID_PATTERN = /^[\w-]{11,20}$/;

/**
 * The watch page's one upstream fetch, shared by `generateMetadata` and the
 * page within a request. Null when every upstream failed.
 */
export const loadWatch = cache(
  async (videoId: string, preferUpstream: UpstreamPlaybackSource | null) => {
    const viewer = await getViewer();
    const origin = requestOriginFromHeaders(await headers());
    try {
      return await loadPlayback(
        getDb(),
        {
          videoId,
          purpose: "watch",
          ...(preferUpstream ? { preferUpstream } : {}),
        },
        viewer ? { userId: viewer.userId, settings: viewer.settings } : null,
        origin,
      );
    } catch {
      return null;
    }
  },
);
