"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRouteErrorRetry } from "@/hooks/use-route-error-retry";

export default function WatchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { retry, isRetrying } = useRouteErrorRetry(reset);

  // Production redacts server component error messages, so the hint cannot be
  // keyed on the upstream status code and stays generic.
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-semibold">Could not load this video</h1>
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950">
        <p className="font-medium text-amber-800 dark:text-amber-200">
          Upstream instance unavailable
        </p>
        <p className="mt-1 text-amber-700 dark:text-amber-300">
          Playback needs a working Piped or Invidious instance. If yours is
          down, blocking this video or rate limiting requests, pick another one
          in{" "}
          <Link href="/settings" className="underline">
            Settings
          </Link>{" "}
          (public instances are listed on{" "}
          <a
            href="https://piped-instances.kavin.rocks/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            piped-instances.kavin.rocks
          </a>
          ), then retry.
        </p>
      </div>
      {error.digest ? (
        <p className="font-mono text-xs text-[hsl(var(--muted-foreground))]">
          Reference: {error.digest}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button onClick={retry} disabled={isRetrying}>
          {isRetrying ? "Retrying…" : "Retry"}
        </Button>
        <Button variant="outline" asChild>
          <Link href="/search">Back to search</Link>
        </Button>
      </div>
    </main>
  );
}
