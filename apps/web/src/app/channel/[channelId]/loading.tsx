import {
  CONTENT_FRAME,
  HERO_COPY,
  HERO_FADE,
  HERO_FRAME,
} from "@/app/channel/[channelId]/channel-frame";
import { ChannelGridSkeleton } from "@/app/channel/[channelId]/channel-video-grid";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** The channel page's footprint while its details and first videos load. */
export default function ChannelLoading() {
  return (
    <div aria-busy="true" className="flex flex-col pb-6">
      <output className="sr-only">Loading channel</output>
      <section
        aria-hidden="true"
        className={cn(
          "relative isolate overflow-hidden bg-surface",
          HERO_FRAME,
        )}
      >
        <div className="absolute inset-0 -z-20 hidden md:block">
          <Skeleton className="size-full rounded-none" />
        </div>
        <div className={HERO_FADE} />
        <div className={HERO_COPY}>
          <Skeleton className="mb-1.5 aspect-[4/1] rounded-panel md:hidden" />
          <div className="flex items-center gap-4 md:gap-[18px]">
            <Skeleton className="size-16 shrink-0 rounded-full md:size-20" />
            <Skeleton className="h-9 w-2/3 rounded-badge md:h-14" />
          </div>
          <Skeleton className="h-4 w-36 rounded-badge" />
          <Skeleton className="h-4 w-full max-w-md rounded-badge" />
          <Skeleton className="mt-1.5 h-9 w-28 rounded-full md:h-11" />
        </div>
      </section>
      <div aria-hidden="true" className={CONTENT_FRAME}>
        <div className="flex h-11 items-center gap-6 border-b border-line">
          <Skeleton className="h-4 w-14 rounded-badge" />
          <Skeleton className="h-4 w-14 rounded-badge" />
          <Skeleton className="h-4 w-14 rounded-badge" />
        </div>
        <ChannelGridSkeleton tab="videos" />
      </div>
    </div>
  );
}
