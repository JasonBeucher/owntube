"use client";

import Link from "next/link";
import { useState } from "react";
import {
  HERO_COPY,
  HERO_FADE,
  HERO_FRAME,
} from "@/app/channel/[channelId]/channel-frame";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import { SubscribeButton } from "@/components/channels/subscribe-button";
import { ChannelThemeMenu } from "@/components/themes/channel-theme-menu";
import { Button } from "@/components/ui/button";
import { gradientForChannelId } from "@/lib/channel-avatar";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
import { cn } from "@/lib/utils";
import { formatSubscribersLabel } from "@/lib/video-display";

/**
 * Darkens the artwork under the text: from the bottom on phones, from the
 * left on wider screens. The scrim is dark in both themes.
 */
const HERO_SCRIM =
  "bg-[linear-gradient(0deg,rgb(var(--scrim))_10%,rgb(var(--scrim)/0.7)_55%,rgb(var(--scrim)/0.45))] md:bg-[linear-gradient(90deg,rgb(var(--scrim)/0.95)_0%,rgb(var(--scrim)/0.75)_34%,rgb(var(--scrim)/0)_64%)]";

/**
 * The banner through the app's image proxy, or null once it failed (a CDN
 * 429, a dead link). The page is server-rendered, so a failure before
 * hydration fires no `error` event: the ref checks for it.
 */
function useBanner(bannerUrl: string | undefined) {
  const src = toBrowserUpstreamImageUrl(bannerUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) return null;
  return {
    src,
    ref: (node: HTMLImageElement | null) => {
      if (node?.complete && node.naturalWidth === 0) setFailedSrc(src);
    },
    onError: () => setFailedSrc(src),
  };
}

export type ChannelHeroProps = {
  channelId: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  subscriberCount?: number;
  signedIn: boolean;
};

/**
 * The channel as a billboard: the banner fills the frame behind the name,
 * the subscriber count, the start of the description and Subscribe. Phones
 * get the banner as a framed strip over a blurred copy of itself; a channel
 * without one gets its gradient.
 */
export function ChannelHero({
  channelId,
  name,
  description,
  avatarUrl,
  bannerUrl,
  subscriberCount,
  signedIn,
}: ChannelHeroProps) {
  const banner = useBanner(bannerUrl);
  const subscribers = formatSubscribersLabel(subscriberCount);
  const signInHref = `/login?callbackUrl=${encodeURIComponent(
    `/channel/${encodeURIComponent(channelId)}`,
  )}`;

  return (
    <section
      aria-labelledby="channel-name"
      className={cn(
        "relative isolate overflow-hidden bg-[rgb(var(--scrim))]",
        HERO_FRAME,
      )}
    >
      <div aria-hidden="true" className="absolute inset-0 -z-20">
        {banner ? (
          // biome-ignore lint/performance/noImgElement: upstream banner through the app's image proxy.
          <img
            src={banner.src}
            ref={banner.ref}
            onError={banner.onError}
            alt=""
            fetchPriority="high"
            referrerPolicy="no-referrer"
            className="size-full scale-125 object-cover opacity-60 blur-2xl md:scale-100 md:opacity-100 md:blur-none"
          />
        ) : (
          <span
            className="absolute inset-0 opacity-70"
            style={{ background: gradientForChannelId(channelId) }}
          />
        )}
      </div>
      <div
        aria-hidden="true"
        className={cn("absolute inset-0 -z-10", HERO_SCRIM)}
      />
      <div aria-hidden="true" className={HERO_FADE} />

      {/* Always dark: the copy sits on the scrim whatever the page theme. */}
      <div data-theme="dark" className={cn(HERO_COPY, "text-fg")}>
        {banner ? (
          <span
            aria-hidden="true"
            className="mb-1.5 block aspect-[4/1] overflow-hidden rounded-panel bg-raised shadow-float md:hidden"
          >
            {/* biome-ignore lint/performance/noImgElement: upstream banner through the app's image proxy. */}
            <img
              src={banner.src}
              ref={banner.ref}
              onError={banner.onError}
              alt=""
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          </span>
        ) : null}
        <div className="flex items-center gap-4 md:gap-[18px]">
          <ChannelAvatar
            channelId={channelId}
            name={name}
            avatarUrl={avatarUrl}
            loading="eager"
            className="size-16 text-2xl md:size-20 md:text-[2rem]"
          />
          <h1
            id="channel-name"
            className="line-clamp-2 min-w-0 font-poster text-[2.25rem] leading-none font-bold text-balance break-words md:text-[clamp(3rem,4.6vw,4.25rem)]"
          >
            {name}
          </h1>
        </div>
        {subscribers ? (
          <p className="text-sm text-fg-2 md:text-md">{subscribers}</p>
        ) : null}
        {description?.trim() ? (
          <p className="clamp-2 text-md text-fg-2 md:text-[1rem] md:leading-[1.55]">
            {description}
          </p>
        ) : null}
        <div className="mt-1.5 flex min-h-9 flex-wrap gap-3 md:min-h-11">
          {signedIn ? (
            <>
              <SubscribeButton
                channelId={channelId}
                look="solid"
                className="md:h-11 md:px-5 md:text-md"
              />
              <ChannelThemeMenu
                channelId={channelId}
                className="md:h-11 md:px-5 md:text-md"
              />
            </>
          ) : (
            <Button
              asChild
              variant="primary"
              size="sm"
              className="rounded-full md:h-11 md:px-5 md:text-md"
            >
              <Link href={signInHref}>Sign in to subscribe</Link>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
