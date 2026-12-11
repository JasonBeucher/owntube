"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { ChannelAbout } from "@/app/channel/[channelId]/channel-about";
import { CONTENT_FRAME } from "@/app/channel/[channelId]/channel-frame";
import {
  CHANNEL_SECTIONS,
  type ChannelSection,
  channelSectionHref,
  parseChannelSection,
} from "@/app/channel/[channelId]/channel-sections";
import { ChannelVideoGrid } from "@/app/channel/[channelId]/channel-video-grid";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import type { ChannelPageResult } from "@/server/services/proxy.types";

/**
 * The channel's sections under the hero. The open one lives in the address
 * (`?tab=`), so it can be linked and survives a reload; switching rewrites
 * the address in place without asking the server again.
 */
export function ChannelContent({
  firstPage,
  signedIn,
}: {
  /** The videos the server rendered, with the channel's details. */
  firstPage: ChannelPageResult;
  signedIn: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const section = parseChannelSection(searchParams.get("tab"));

  function open(next: ChannelSection) {
    window.history.replaceState(
      null,
      "",
      channelSectionHref(pathname, searchParams.toString(), next),
    );
  }

  return (
    <div className={CONTENT_FRAME}>
      <Tabs
        label="Channel sections"
        idPrefix="channel"
        options={CHANNEL_SECTIONS}
        value={section}
        onChange={open}
      />
      <TabPanel idPrefix="channel" value={section}>
        {section === "about" ? (
          <ChannelAbout
            channelId={firstPage.channelId}
            description={firstPage.description}
            subscriberCount={firstPage.subscriberCount}
          />
        ) : (
          <ChannelVideoGrid
            key={section}
            channelId={firstPage.channelId}
            tab={section}
            initialPage={section === "videos" ? firstPage : undefined}
            signedIn={signedIn}
          />
        )}
      </TabPanel>
    </div>
  );
}
