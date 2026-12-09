import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SearchForm } from "@/components/search/search-form";
import { SearchResults } from "@/components/search/search-results";
import { SearchResultsSkeleton } from "@/components/search/search-results-skeleton";

type SearchPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    sort?: string | string[];
  }>;
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const sp = await searchParams;
  const raw = sp.q;
  const q = typeof raw === "string" ? raw.trim() : "";
  const sortRaw = sp.sort;
  const sort =
    typeof sortRaw === "string" &&
    (sortRaw === "relevance" || sortRaw === "newest" || sortRaw === "views")
      ? sortRaw
      : "relevance";
  // Bare `/search` (sidebar links, "Back to search", empty topbar submit)
  // opens an empty search page instead of bouncing to home.
  if (!q) {
    return (
      <main className="ot-page flex min-h-0 flex-1 flex-col gap-6 pt-1">
        <PageHeader
          title="Search"
          subtitle="Find videos and channels on your Piped / Invidious instances."
        />
        <SearchForm />
      </main>
    );
  }

  return (
    <main className="ot-page flex min-h-0 flex-1 flex-col gap-6 pt-1">
      <Suspense fallback={<SearchResultsSkeleton />}>
        <SearchResults query={q} sort={sort} />
      </Suspense>
    </main>
  );
}
