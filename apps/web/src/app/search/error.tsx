"use client";

import { Button } from "@/components/ui/button";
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
    <main className="ot-page flex min-h-0 flex-1 flex-col gap-4 pt-1">
      <h1 className="text-2xl font-semibold">Search failed</h1>
      <p className="max-w-2xl text-sm text-[hsl(var(--muted-foreground))]">
        Your Piped / Invidious instances may be down or rate limiting requests.
        Wait a moment and try again, or pick other instances in Settings.
      </p>
      {error.digest ? (
        <p className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
          Reference: {error.digest}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={retry} disabled={isRetrying}>
          {isRetrying ? "Retrying…" : "Try again"}
        </Button>
      </div>
    </main>
  );
}
