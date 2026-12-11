import { Skeleton } from "@/components/ui/skeleton";
import { VideoCardSkeleton } from "@/components/ui/video-card";

/** The results grid: as many 16:9 cards a row as fit at 260 px or more. */
export const SEARCH_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-3 gap-y-8";

const CARD_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

/** The results' place while the search runs: a channel card, then videos. */
export function SearchResultsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-10">
      <Skeleton className="h-40 w-full max-w-[880px] rounded-panel" />
      <div>
        <Skeleton className="mb-3.5 h-6 w-24 rounded-badge" />
        <div className={SEARCH_GRID}>
          {CARD_KEYS.map((key) => (
            <VideoCardSkeleton key={key} />
          ))}
        </div>
      </div>
    </div>
  );
}
