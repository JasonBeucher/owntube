"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchStreamLink } from "@trpc/client";
import { useState } from "react";
import superjson from "superjson";
import { MiniPlayerSync } from "@/components/settings/mini-player-sync";
import { SponsorBlockSync } from "@/components/settings/sponsorblock-sync";
import { ThemeSync } from "@/components/settings/theme-sync";
import { trpc } from "@/trpc/react";

function getBaseUrl() {
  if (typeof window !== "undefined") {
    return "";
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

export function Providers({
  children,
  isLoggedIn,
}: {
  children: React.ReactNode;
  isLoggedIn: boolean;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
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
          url: `${getBaseUrl()}/api/trpc`,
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
        <ThemeSync accountSync={isLoggedIn} />
        <MiniPlayerSync enabled={isLoggedIn} />
        <SponsorBlockSync enabled={isLoggedIn} />
        {children}
      </QueryClientProvider>
    </trpc.Provider>
  );
}
