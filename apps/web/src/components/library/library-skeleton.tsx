import { LibraryRowsSkeleton } from "@/components/library/library-video-row";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoCardSkeleton } from "@/components/ui/video-card";

const CARD_KEYS = ["a", "b", "c", "d", "e"] as const;

/** My owntube's place while the route loads: header, Watch later, playlists, history. */
export function LibrarySkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-10 overflow-hidden pt-6 pb-10 md:gap-12 lg:pt-9"
    >
      <div className="gutter flex items-center gap-6">
        <Skeleton className="size-16 shrink-0 rounded-panel sm:size-[88px] sm:rounded-[16px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Skeleton className="h-9 w-56 lg:h-11" />
          <Skeleton className="h-4 w-full max-w-sm rounded-badge" />
        </div>
      </div>
      <div className="gutter flex flex-col gap-3.5">
        <Skeleton className="h-6 w-36" />
        <div className="flex gap-3">
          {CARD_KEYS.map((key) => (
            <VideoCardSkeleton
              key={key}
              className="w-[clamp(220px,21vw,320px)] shrink-0"
            />
          ))}
        </div>
      </div>
      <div className="gutter flex flex-col gap-3.5">
        <Skeleton className="h-6 w-28" />
        <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-x-4">
          {CARD_KEYS.slice(0, 4).map((key) => (
            <Skeleton key={key} className="mt-3 aspect-video" />
          ))}
        </div>
      </div>
      <div className="gutter flex max-w-[960px] flex-col gap-3.5">
        <Skeleton className="h-6 w-24" />
        <LibraryRowsSkeleton count={4} />
      </div>
    </div>
  );
}
