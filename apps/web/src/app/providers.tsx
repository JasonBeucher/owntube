"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchStreamLink } from "@trpc/client";
import { type ReactNode, useState } from "react";
import superjson from "superjson";
import { PlayerProvider } from "@/player/react/player-context";
import { trpc } from "@/trpc/react";

export function Providers({
  signedIn,
  children,
}: {
  signedIn: boolean;
  children: ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        // Streamed batches resolve each call as soon as it is ready, so fast
        // reads (subscription state, likes) don't wait on slow upstream calls
        // (comments, SponsorBlock) batched with them.
        httpBatchStreamLink({
          url: "/api/trpc",
          transformer: superjson,
          // Long inputs (Shorts exclusion lists) would otherwise build GET URLs
          // past what proxies accept; past this length batches split.
          maxURLLength: 2083,
        }),
      ],
    }),
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <PlayerProvider signedIn={signedIn}>{children}</PlayerProvider>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
