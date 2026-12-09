import { collectInvidiousOrigins } from "@/lib/channel-avatar-proxy";

/**
 * Hands the configured Invidious origins to the browser before hydration so
 * thumbnail and avatar URLs resolve to the same same-origin hop as on the server.
 */
export function UpstreamOriginsScript() {
  const origins = JSON.stringify(collectInvidiousOrigins()).replace(
    /</g,
    "\\u003c",
  );
  return (
    <script
      // biome-ignore lint/security/noDangerouslySetInnerHtml: inline boot script
      dangerouslySetInnerHTML={{
        __html: `window.__OWNTUBE_INVIDIOUS_ORIGINS__=${origins};`,
      }}
    />
  );
}
