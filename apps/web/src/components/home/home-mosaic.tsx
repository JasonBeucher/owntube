import Link from "next/link";
import { VideoCardDurationBadge } from "@/components/videos/video-card-duration-badge";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { cn } from "@/lib/utils";
import { formatViews } from "@/lib/video-display";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Repeating tile sizes; with grid-auto-flow: dense the holes fill themselves. */
const TILE_SPANS = [
  "col-span-2 row-span-2",
  "",
  "row-span-2",
  "col-span-2",
  "",
  "",
  "col-span-2 row-span-2",
  "",
] as const;

type HomeMosaicProps = {
  videos: UnifiedVideo[];
  /** First tile is the featured video ("Now showing"). */
  featuredFirst?: boolean;
};

/** Bento grid of mixed-size tiles with the label on a panel over the image. */
export function HomeMosaic({ videos, featuredFirst = false }: HomeMosaicProps) {
  return (
    <ul className="ot-mosaic">
      {videos.map((v, index) => {
        const span = TILE_SPANS[index % TILE_SPANS.length];
        const big = span.includes("row-span-2") && span.includes("col-span-2");
        const featured = featuredFirst && index === 0;
        const meta = [v.channelName, formatViews(v.viewCount)]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={v.videoId} className={span}>
            <Link
              href={`/watch/${encodeURIComponent(v.videoId)}`}
              prefetch={false}
              className="ot-video-card group block h-full"
            >
              <article className="ot-video-card-thumbnail relative h-full overflow-hidden bg-[hsl(var(--plate))]">
                {v.thumbnailUrl ? (
                  <VideoThumbnailImg
                    url={v.thumbnailUrl}
                    videoId={v.videoId}
                    variant={big ? "hero" : "default"}
                    className="absolute inset-0 h-full w-full object-cover"
                    loading={index < 4 ? "eager" : "lazy"}
                  />
                ) : null}
                <VideoCardDurationBadge
                  durationSeconds={v.durationSeconds}
                  isLive={v.isLive}
                  isUpcoming={v.isUpcoming}
                  className="top-2 right-2 px-1.5 py-0.5 text-xs"
                />
                <div
                  className={cn(
                    "absolute bg-[hsl(var(--card))] text-[hsl(var(--card-foreground))]",
                    big
                      ? "inset-x-3 bottom-3 max-w-xl px-5 py-4 sm:inset-x-4 sm:bottom-4"
                      : "inset-x-2 bottom-2 px-3 py-2",
                  )}
                >
                  {featured ? (
                    <p className="mb-2 flex items-center gap-2 font-pixel text-xs uppercase tracking-wider">
                      Now showing
                    </p>
                  ) : null}
                  <h3
                    className={cn(
                      "ot-video-card-title font-semibold leading-tight",
                      big
                        ? "text-lg font-bold tracking-[-0.02em] sm:text-2xl"
                        : "text-sm",
                    )}
                  >
                    {v.title}
                  </h3>
                  {meta ? (
                    <p className="mt-1 truncate text-xs text-[hsl(var(--muted-foreground))]">
                      {meta}
                    </p>
                  ) : null}
                </div>
              </article>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
