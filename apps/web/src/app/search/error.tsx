"use client";

import { SearchTitle } from "@/components/search/search-title";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { useRouteErrorRetry } from "@/hooks/use-route-error-retry";

export default function SearchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { retry, isRetrying } = useRouteErrorRetry(reset);
  return (
    <div className="gutter flex flex-col items-start gap-6 pt-6 pb-10 lg:gap-8 lg:pt-9">
      <SearchTitle>Search</SearchTitle>
      <div
        role="alert"
        className="flex w-full max-w-[880px] flex-col items-start gap-3 rounded-panel bg-surface p-5 sm:p-6"
      >
        <IconWarning size={24} className="text-warn" />
        <p className="text-md font-semibold">Search failed.</p>
        <p className="text-sm text-muted">
          Something went wrong on the server. Try again in a moment.
        </p>
        {error.digest ? (
          <p className="font-mono text-xs text-muted">
            Reference: {error.digest}
          </p>
        ) : null}
        <Button variant="primary" onClick={retry} disabled={isRetrying}>
          {isRetrying ? "Retrying…" : "Try again"}
        </Button>
      </div>
    </div>
  );
}
