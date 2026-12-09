import { createTRPCClient, httpLink } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
// Type-only: erased by Babel, so Metro never bundles server code.
import type { AppRouter } from "@web/server/trpc/root";
import superjson from "superjson";
import { isCloudflareAccessResponse } from "@/lib/cloudflare-access";
import {
  getCloudflareHeaders,
  getInstanceUrl,
  getToken,
  signOut,
} from "@/lib/session";

export type {
  UnifiedChannel,
  UnifiedComment,
  UnifiedVideo,
  VideoDetail,
} from "@web/server/services/proxy.types";

export type Outputs = inferRouterOutputs<AppRouter>;

// httpLink fixes its URL at creation; requests go to this placeholder
// origin and the fetch wrapper swaps in the current instance, so changing the
// instance in Settings applies without recreating the client.
const PLACEHOLDER_ORIGIN = "http://instance.owntube.invalid";

export const api = createTRPCClient<AppRouter>({
  links: [
    // Feed generation must not hold up independent settings/history requests.
    httpLink({
      url: `${PLACEHOLDER_ORIGIN}/api/trpc`,
      transformer: superjson,
      headers: () => {
        const token = getToken();
        return {
          ...getCloudflareHeaders(getInstanceUrl()),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        };
      },
      fetch: async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();
        const response = await fetch(
          url.replace(PLACEHOLDER_ORIGIN, getInstanceUrl()),
          init,
        );
        if (
          !response.headers.get("content-type")?.includes("application/json")
        ) {
          throw new Error(
            isCloudflareAccessResponse(response)
              ? "Server access was blocked. Open Cloudflare Access to check the service token and Service Auth policy."
              : `Server error (HTTP ${response.status})`,
          );
        }
        // Device tokens expire after 30 days. Without this the app would look
        // signed in while every protected call fails.
        if (response.status === 401 && getToken()) await signOut();
        return response;
      },
    }),
  ],
});

/** tRPC errors already carry the server's message (rate limit, upstream down…). */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message === "Network request failed"
      ? `Can't reach ${getInstanceUrl()}. Check the instance in Settings.`
      : error.message;
  }
  return "Something went wrong.";
}
