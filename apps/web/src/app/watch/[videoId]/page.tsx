import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadWatch, VIDEO_ID_PATTERN } from "@/app/watch/[videoId]/load-watch";
import { WatchDetails } from "@/app/watch/[videoId]/watch-details";
import { IconExternal, IconWarning } from "@/components/ui/icons";
import { parseStartParam } from "@/player/core/format";
import type { SourceKind } from "@/player/core/source-selection";
import { WatchPlayer } from "@/player/ui/watch-player";
import type { PlaybackPlanResult } from "@/server/playback/plan.types";
import type { UpstreamPlaybackSource } from "@/server/services/proxy.types";
import { normalizeTrendingRegionStored } from "@/server/settings/profile";
import { getViewer } from "@/server/viewer";

type WatchPageProps = {
  params: Promise<{ videoId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function upstreamParam(
  value: string | undefined,
): UpstreamPlaybackSource | null {
  return value === "piped" || value === "invidious" ? value : null;
}

function sourceParam(value: string | undefined): SourceKind | null {
  return value === "hls" || value === "muxed" || value === "split"
    ? value
    : null;
}

export async function generateMetadata({
  params,
  searchParams,
}: WatchPageProps): Promise<Metadata> {
  const { videoId } = await params;
  if (!VIDEO_ID_PATTERN.test(videoId)) return { title: "Video" };
  const upstream = upstreamParam(first((await searchParams).upstream));
  const loaded = await loadWatch(videoId, upstream);
  return { title: loaded?.detail?.title ?? "Video" };
}

/** Why a video can't start, shown in the player's place. */
function Unplayable({
  videoId,
  result,
}: {
  videoId: string;
  result: Exclude<PlaybackPlanResult, { status: "ok" }> | null;
}) {
  const poster = result?.status === "unsupported" ? result.poster : null;
  const message =
    result === null
      ? "We couldn't reach a video source. Try again in a moment."
      : result.status === "unsupported"
        ? result.dashOnly
          ? "This video is only offered in a format this app can't play."
          : "No playable stream was found for this video."
        : result.message;
  const title =
    result?.status === "upcoming"
      ? "Not live yet"
      : result?.status === "age-restricted"
        ? "Age-restricted video"
        : "Can't play this video";

  return (
    <section
      aria-label="Video player"
      className="relative grid aspect-video max-h-[calc(100dvh-96px)] w-full place-items-center overflow-hidden bg-black text-white"
    >
      {poster ? (
        // biome-ignore lint/performance/noImgElement: upstream poster through the app's proxy.
        <img
          src={poster}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-30"
        />
      ) : null}
      <div className="relative flex max-w-md flex-col items-center gap-3 px-6 text-center">
        <IconWarning size={32} />
        <h1 className="font-display text-h2 font-bold">{title}</h1>
        <p className="text-md text-fg-2">{message}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link
            href={`/watch/${videoId}`}
            className="inline-flex h-11 items-center rounded-card bg-white px-5 font-semibold text-black hover:opacity-90"
          >
            Try again
          </Link>
          <a
            href={`https://www.youtube.com/watch?v=${videoId}`}
            rel="noreferrer"
            target="_blank"
            className="glass-light inline-flex h-11 items-center gap-2 rounded-card px-5 font-semibold text-white hover:bg-white/25"
          >
            Open on YouTube
            <IconExternal size={16} />
          </a>
        </div>
      </div>
    </section>
  );
}

export default async function WatchPage({
  params,
  searchParams,
}: WatchPageProps) {
  const { videoId } = await params;
  if (!VIDEO_ID_PATTERN.test(videoId)) notFound();
  const query = await searchParams;
  const [loaded, viewer] = await Promise.all([
    loadWatch(videoId, upstreamParam(first(query.upstream))),
    getViewer(),
  ]);
  const result = loaded?.result ?? null;

  return (
    <>
      {result?.status === "ok" ? (
        <WatchPlayer
          key={result.plan.videoId}
          plan={result.plan}
          startParam={parseStartParam(first(query.t))}
          override={sourceParam(first(query.source))}
          debug={first(query.playerDebug) === "1"}
          theaterDefault={viewer?.settings.defaultCinemaMode ?? false}
        />
      ) : (
        <Unplayable videoId={videoId} result={result} />
      )}
      {loaded?.detail ? (
        <WatchDetails
          detail={loaded.detail}
          signedIn={viewer !== null}
          region={normalizeTrendingRegionStored(
            viewer?.settings.trendingRegion,
          )}
          hideRestricted={viewer?.settings.hideRestrictedVideos ?? true}
        />
      ) : null}
    </>
  );
}
