import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchBox } from "@/components/search/search-box";
import {
  HISTORY_QUERY_MAX,
  readSearchQuery,
  SEARCH_PAGE_SIZE,
} from "@/components/search/search-results";
import { SearchResultsSkeleton } from "@/components/search/search-skeleton";
import { SearchTitle } from "@/components/search/search-title";
import {
  type SearchFailure,
  SearchView,
} from "@/components/search/search-view";
import type { SearchVideosResult } from "@/server/services/proxy.types";
import { createCaller } from "@/server/trpc/caller";
import { getViewer } from "@/server/viewer";

/** History rows scanned for matches; repeats of a video fold into one. */
const HISTORY_SCAN = 24;

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[] }>;
};

export async function generateMetadata({
  searchParams,
}: SearchPageProps): Promise<Metadata> {
  const q = readSearchQuery((await searchParams).q);
  return { title: q || "Search" };
}

/**
 * The first page of results and the viewer's matching history, fetched
 * together. Sources being down or rate limited is an answer the page shows;
 * anything else goes to the error boundary.
 */
async function SearchResults({
  q,
  signedIn,
}: {
  q: string;
  signedIn: boolean;
}) {
  const caller = await createCaller();
  const [search, historyRows] = await Promise.all([
    caller.search.videos({ q, limit: SEARCH_PAGE_SIZE }).then(
      (first): { first: SearchVideosResult; failure: null } => ({
        first,
        failure: null,
      }),
      (error: unknown): { first: null; failure: SearchFailure } => {
        if (
          error instanceof TRPCError &&
          (error.code === "BAD_GATEWAY" || error.code === "TOO_MANY_REQUESTS")
        ) {
          return {
            first: null,
            failure: { code: error.code, message: error.message },
          };
        }
        throw error;
      },
    ),
    signedIn
      ? caller.history
          .list({
            page: 1,
            pageSize: HISTORY_SCAN,
            q: q.slice(0, HISTORY_QUERY_MAX),
          })
          // The history section is extra: without it the results still stand.
          .catch(() => null)
      : null,
  ]);
  return (
    <SearchView
      q={q}
      signedIn={signedIn}
      first={search.first}
      failure={search.failure}
      historyRows={historyRows}
    />
  );
}

/**
 * `/search?q=`: channels and videos from the video sources, plus what the
 * viewer already watched that matches. Without a query, a search field.
 */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const q = readSearchQuery((await searchParams).q);
  const viewer = await getViewer();

  if (!q) {
    return (
      <div className="gutter flex flex-col items-start gap-3 pt-6 pb-10 lg:pt-9">
        <SearchTitle>Search</SearchTitle>
        <p className="text-md text-muted">
          Find videos and channels from your video sources.
        </p>
        <SearchBox autoFocus className="mt-3 w-full max-w-2xl" />
      </div>
    );
  }

  return (
    <div className="gutter flex flex-col gap-6 pt-6 pb-10 lg:gap-8 lg:pt-9">
      {/* The header only has a search button: the field keeps the query here. */}
      <SearchBox className="w-full max-w-2xl" />
      <SearchTitle>Results for “{q}”</SearchTitle>
      <Suspense
        key={q}
        fallback={
          <>
            <output className="sr-only">Searching…</output>
            <SearchResultsSkeleton />
          </>
        }
      >
        <SearchResults q={q} signedIn={viewer !== null} />
      </Suspense>
    </div>
  );
}
