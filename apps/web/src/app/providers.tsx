"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchStreamLink, httpLink, splitLink } from "@trpc/client";
import { type ReactNode, useState } from "react";
import superjson from "superjson";
import { exceedsBatchedUrl } from "@/lib/trpc-batch-url";
import { PlayerProvider } from "@/player/react/player-context";
import { trpc } from "@/trpc/react";

const TRPC_URL = "/api/trpc";
/**
 * Long inputs (Shorts exclusion lists) would otherwise build GET URLs past
 * what proxies accept; past this length batches split.
 */
const MAX_BATCHED_URL_LENGTH = 2083;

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
        splitLink({
          // A query too long to batch even alone (a channel's continuation
          // token) goes out by itself: the batching link would refuse it.
          condition: (op) =>
            exceedsBatchedUrl(op, {
              url: TRPC_URL,
              maxLength: MAX_BATCHED_URL_LENGTH,
              serialize: (input) => superjson.serialize(input),
            }),
          true: httpLink({ url: TRPC_URL, transformer: superjson }),
          // Streamed batches resolve each call as soon as it is ready, so fast
          // reads (subscription state, likes) don't wait on slow upstream
          // calls (comments, SponsorBlock) batched with them.
          false: httpBatchStreamLink({
            url: TRPC_URL,
            transformer: superjson,
            maxURLLength: MAX_BATCHED_URL_LENGTH,
          }),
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
