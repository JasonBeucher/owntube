import { SearchResultsSkeleton } from "@/components/search/search-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function SearchLoading() {
  return (
    <div className="gutter flex flex-col gap-6 pt-6 pb-10 lg:gap-8 lg:pt-9">
      <output className="sr-only">Searching…</output>
      <Skeleton className="h-11 rounded-full lg:hidden" />
      <Skeleton className="h-8 w-72 max-w-full rounded-badge sm:h-10" />
      <SearchResultsSkeleton />
    </div>
  );
}
