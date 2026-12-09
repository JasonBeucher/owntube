import { SearchResultsSkeleton } from "@/components/search/search-results-skeleton";

export default function SearchLoading() {
  return (
    <main className="ot-page flex min-h-0 flex-1 flex-col gap-6 pt-1">
      <SearchResultsSkeleton />
    </main>
  );
}
