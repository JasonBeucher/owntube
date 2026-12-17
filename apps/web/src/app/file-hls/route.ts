import { getDb } from "@/server/db/client";
import {
  fileHlsMediaFileFromQuery,
  fileHlsMediaPlaylistOf,
  knownFileHlsMaster,
  prepareFileHls,
} from "@/server/playback/file-hls";
import { requestOriginFromHeaders } from "@/server/request-origin";
import { fetchVideoDetail } from "@/server/services/proxy";

function playlist(body: string, cacheControl: string): Response {
  return new Response(body, {
    headers: {
      "content-type": "application/vnd.apple.mpegurl",
      "cache-control": cacheControl,
    },
  });
}

async function masterPlaylist(
  request: Request,
  videoId: string,
  max: string | null,
): Promise<Response> {
  if (!/^[\w-]{11,20}$/.test(videoId)) {
    return new Response("invalid video", { status: 400 });
  }
  const maxHeight = max && /^\d{3,4}$/.test(max) ? Number(max) : null;
  const origin = requestOriginFromHeaders(request.headers);
  // Written when the plan naming this playlist was built, as a rule.
  const known = knownFileHlsMaster(videoId, maxHeight, origin.appOrigin);
  if (known) return playlist(known, "no-store");
  let body: string | null;
  try {
    const detail = await fetchVideoDetail(getDb(), { videoId });
    body = prepareFileHls(detail, maxHeight, origin);
  } catch {
    return new Response("video unavailable", { status: 502 });
  }
  if (!body) return new Response("no HLS for this video", { status: 404 });
  return playlist(body, "no-store");
}

async function mediaPlaylist(
  request: Request,
  query: URLSearchParams,
): Promise<Response> {
  const { appOrigin } = requestOriginFromHeaders(request.headers);
  const media = fileHlsMediaFileFromQuery(query, appOrigin);
  if (!media) return new Response("invalid file", { status: 400 });
  const body = await fileHlsMediaPlaylistOf(media);
  if (!body) return new Response("index unavailable", { status: 502 });
  return playlist(body, "private, max-age=600");
}

/**
 * HLS playlists over a video's fragmented MP4 files (see `lib/file-hls.ts`):
 * `?v=<videoId>&max=<height>` is the master playlist, `?src=…&init=…&index=…`
 * the playlist of one file, built from its fragment index.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  if (query.has("src")) return mediaPlaylist(request, query);
  const videoId = query.get("v");
  if (videoId !== null) {
    return masterPlaylist(request, videoId, query.get("max"));
  }
  return new Response("missing v or src", { status: 400 });
}
