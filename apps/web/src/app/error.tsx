"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRouteErrorRetry } from "@/hooks/use-route-error-retry";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { retry, isRetrying } = useRouteErrorRetry(reset);

  return (
    <main className="ot-page flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Could not load this page</h1>
      <p className="max-w-2xl text-sm text-[hsl(var(--muted-foreground))]">
        Videos and channels come from your Piped / Invidious instances. They may
        be down or rate limiting requests: wait a moment and try again, or pick
        other instances in Settings.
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
        <Button variant="outline" asChild>
          <Link href="/settings">Settings</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Home</Link>
        </Button>
      </div>
    </main>
  );
}
