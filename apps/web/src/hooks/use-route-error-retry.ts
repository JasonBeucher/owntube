"use client";

import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";

/**
 * Retry for App Router error boundaries. `reset()` alone only re-renders the
 * client tree with the cached server payload, so a failed server component
 * would fail again; `router.refresh()` re-fetches it in the same transition.
 */
export function useRouteErrorRetry(reset: () => void) {
  const router = useRouter();
  const [isRetrying, startTransition] = useTransition();
  const retry = useCallback(() => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }, [reset, router]);
  return { retry, isRetrying };
}
