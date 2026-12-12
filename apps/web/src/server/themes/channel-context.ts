import { cleanChannelDescription } from "@/lib/channel-description";
import { logger } from "@/lib/logger";
import type { AppDb } from "@/server/db/client";
import {
  fetchChannelPage,
  type ProxySourceOverrides,
  readCachedChannelFirstPage,
} from "@/server/services/proxy";
import type { ChannelPageResult } from "@/server/services/proxy.types";

/** What the LLM is told about a channel. */
export type ChannelContext = {
  channelId: string;
  name: string;
  description: string;
  titles: string[];
  source: "cache" | "upstream" | "name";
};

const TITLES_PER_CHANNEL = 10;

function fromPage(
  channelId: string,
  fallbackName: string,
  page: ChannelPageResult,
  source: "cache" | "upstream",
): ChannelContext {
  return {
    channelId,
    name: page.name?.trim() || fallbackName,
    description: cleanChannelDescription(page.description),
    titles: page.videos
      .slice(0, TITLES_PER_CHANNEL)
      .map((video) => video.title),
    source,
  };
}

/**
 * Description and latest titles of a channel: the last cached page (even an
 * old one, a channel rarely changes topic), else one upstream read, else the
 * name alone.
 */
export async function loadChannelContext(
  db: AppDb,
  channelId: string,
  knownName: string | null,
  overrides: ProxySourceOverrides | undefined,
): Promise<ChannelContext> {
  const fallbackName = knownName?.trim() || channelId;
  const cached = readCachedChannelFirstPage(db, channelId);
  if (cached && (cached.page.videos.length > 0 || cached.page.description)) {
    return fromPage(channelId, fallbackName, cached.page, "cache");
  }
  try {
    const page = await fetchChannelPage(db, { channelId }, overrides);
    if (page.videos.length > 0 || page.description) {
      return fromPage(channelId, fallbackName, page, "upstream");
    }
  } catch (error) {
    logger.debug("themes.channel_context_unavailable", {
      channelId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return {
    channelId,
    name: fallbackName,
    description: "",
    titles: [],
    source: "name",
  };
}
