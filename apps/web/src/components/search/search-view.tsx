"use client";

import { SearchChannels } from "@/components/search/search-channels";
import { SearchHistory } from "@/components/search/search-history";
import {
  buildDidYouMeanSuggestions,
  describeSearchFailure,
  type HistoryMatchRow,
} from "@/components/search/search-results";
import { SearchVideoGrid } from "@/components/search/search-video-grid";
import { useSearchResults } from "@/components/search/use-search-results";
import { Button } from "@/components/ui/button";
import { ChipLink } from "@/components/ui/chip";
import { IconWarning } from "@/components/ui/icons";
import { trpcErrorCode } from "@/lib/trpc-error-code";
import type { SearchVideosResult } from "@/server/services/proxy.types";

/** Why the server-rendered search failed, when it did. */
export type SearchFailure = { code: string; message: string };

function FailurePanel({
  code,
  message,
  retrying,
  onRetry,
}: {
  code: string | undefined;
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  const { title, hint } = describeSearchFailure(code);
  return (
    <div
      role="alert"
      className="flex max-w-[880px] flex-col items-start gap-3 rounded-panel bg-surface p-5 sm:p-6"
    >
      <IconWarning size={24} className="text-warn" />
      <p className="text-md font-semibold">{title}</p>
      <p className="text-sm text-muted">{hint}</p>
      {message && code !== "TOO_MANY_REQUESTS" ? (
        <p className="font-mono text-xs break-words text-muted">{message}</p>
      ) : null}
      <Button variant="primary" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying…" : "Try again"}
      </Button>
    </div>
  );
}

function EmptyResults({ q }: { q: string }) {
  const suggestions = buildDidYouMeanSuggestions(q);
  return (
    <div className="flex max-w-[880px] flex-col items-start gap-3 rounded-panel bg-surface p-5 sm:p-6">
      <h2 className="font-display text-h2 font-bold break-words">
        No results for “{q}”
      </h2>
      <p className="text-md text-muted">
        Try fewer words, other spellings or broader terms.
      </p>
      {suggestions.length > 0 ? (
        <div className="mt-1 flex flex-col gap-2.5">
          <p className="text-sm font-semibold">Did you mean</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <ChipLink
                key={suggestion}
                href={`/search?q=${encodeURIComponent(suggestion)}`}
              >
                {suggestion}
              </ChipLink>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Search results under the page title: channels first, then the viewer's
 * own history, then videos that load on as the page scrolls. A failed or
 * empty search says so at the top; history matches still show below.
 */
export function SearchView({
  q,
  signedIn,
  first,
  failure,
  historyRows,
}: {
  q: string;
  signedIn: boolean;
  first: SearchVideosResult | null;
  failure: SearchFailure | null;
  /** `history.list` rows matching the query; null without an account. */
  historyRows: readonly HistoryMatchRow[] | null;
}) {
  const { query, videos, channels, stale, retry } = useSearchResults(q, first);
  const failed = query.data
    ? null
    : query.error
      ? { code: trpcErrorCode(query.error), message: query.error.message }
      : failure;
  const empty =
    query.data !== undefined && videos.length === 0 && channels.length === 0;

  return (
    <div className="flex flex-col gap-10">
      {failed ? (
        <FailurePanel
          code={failed.code}
          message={failed.message}
          retrying={query.isFetching}
          onRetry={retry}
        />
      ) : null}
      {empty ? <EmptyResults q={q} /> : null}
      {stale ? (
        <p className="-mb-4 flex items-start gap-2 text-sm text-warn">
          <IconWarning size={18} className="shrink-0" />
          The video sources didn't answer, so these results come from an earlier
          search.
        </p>
      ) : null}
      {channels.length > 0 ? (
        <SearchChannels channels={channels} signedIn={signedIn} />
      ) : null}
      {signedIn && historyRows ? <SearchHistory rows={historyRows} /> : null}
      {videos.length > 0 ? (
        <SearchVideoGrid
          videos={videos}
          signedIn={signedIn}
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          nextPageFailed={query.isFetchNextPageError}
          fetchNextPage={query.fetchNextPage}
        />
      ) : null}
    </div>
  );
}
