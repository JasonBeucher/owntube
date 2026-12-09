"use client";

import { useState } from "react";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";

const BANNER_SIZE_CLASS = "h-[210px] w-full sm:h-[250px]";

/** Channel banner with the same same-origin hop as avatars and a fallback when it fails (e.g. CDN 429). */
export function ChannelBanner({ bannerUrl }: { bannerUrl?: string }) {
  const resolvedUrl = toBrowserUpstreamImageUrl(bannerUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!resolvedUrl || failedUrl === resolvedUrl) {
    return (
      <div
        className={`${BANNER_SIZE_CLASS} bg-[radial-gradient(circle_at_top_left,hsl(var(--primary)_/_0.3),transparent_50%),radial-gradient(circle_at_bottom_right,hsl(var(--accent)_/_0.3),transparent_45%),hsl(var(--muted)_/_0.35)]`}
      />
    );
  }

  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: third-party channel banner */}
      <img
        src={resolvedUrl}
        alt=""
        className={`${BANNER_SIZE_CLASS} object-cover`}
        referrerPolicy="no-referrer"
        // The banner is server-rendered: a failure before hydration fires no onError.
        ref={(node) => {
          if (node?.complete && node.naturalWidth === 0) {
            setFailedUrl(resolvedUrl);
          }
        }}
        onError={() => setFailedUrl(resolvedUrl)}
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
        aria-hidden
      />
    </>
  );
}
