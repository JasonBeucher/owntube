import { z } from "zod";
import { isDiscoveryShortVideo } from "@/lib/short-video";
import type { LlmMessage } from "@/server/llm/client";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import {
  describeThemesForPrompt,
  OTHER_THEME_ID,
  type ThemeForPrompt,
} from "@/server/themes/prompts";

/**
 * Discovery: the local LLM turns the user's themes into searches on nearby
 * topics, and the results are kept only from channels the user does not know.
 * This file holds the pure parts: the prompt, the answer and the selection.
 */

export const DISCOVERY_SEARCH_COUNT = 8;
const QUERY_MIN_LENGTH = 3;
const QUERY_MAX_LENGTH = 80;
const HASHTAG_SPAM = 3;
const SEPARATOR_SPAM = 4;

export function buildDiscoveryMessages(
  themes: readonly ThemeForPrompt[],
  knownChannels: readonly string[],
): LlmMessage[] {
  const themeLines = describeThemesForPrompt(themes)
    .split("\n")
    .slice(0, -1)
    .join("\n");
  return [
    {
      role: "system",
      content: [
        "Tu aides l'utilisateur d'un lecteur YouTube personnel à découvrir des vidéos hors de ses habitudes, mais qui pourraient lui plaire.",
        "Ses thèmes préférés, du plus regardé au moins regardé :",
        themeLines,
        "",
        `Propose ${DISCOVERY_SEARCH_COUNT} recherches YouTube de 2 à 5 mots sur des sujets voisins de ces thèmes qu'il ne regarde pas encore : un domaine proche, un autre format, un autre angle.`,
        "Règles :",
        "- jamais le nom d'une chaîne qu'il connaît, ni un sujet qu'il couvre déjà ;",
        "- des sujets durables, pas l'actualité du jour ;",
        "- écris chaque recherche en français, ou en anglais si le sujet se trouve surtout en anglais ;",
        "- répartis les recherches sur plusieurs thèmes.",
        'Réponds uniquement en JSON : {"searches":[{"query":"…","theme":"id du thème d\'origine","reason":"une phrase"}]}',
      ].join("\n"),
    },
    {
      role: "user",
      content: `Chaînes qu'il connaît déjà : ${knownChannels.join(", ") || "(aucune)"}`,
    },
  ];
}

export const discoveryAnswerSchema = z.object({
  searches: z
    .array(
      z.object({
        query: z.string(),
        theme: z.string().nullable().optional(),
        reason: z.string().nullable().optional(),
      }),
    )
    .max(40),
});

export type DiscoverySearch = {
  query: string;
  themeSlug: string | null;
};

/** Trimmed, unique searches of a sensible length, at most `max`. */
export function normalizeDiscoverySearches(
  answer: z.infer<typeof discoveryAnswerSchema>,
  validSlugs: ReadonlySet<string>,
  max = DISCOVERY_SEARCH_COUNT,
): DiscoverySearch[] {
  const seen = new Set<string>();
  const out: DiscoverySearch[] = [];
  for (const search of answer.searches) {
    if (out.length >= max) break;
    const query = search.query.replace(/\s+/g, " ").trim();
    const key = query.toLowerCase();
    if (
      query.length < QUERY_MIN_LENGTH ||
      query.length > QUERY_MAX_LENGTH ||
      seen.has(key)
    ) {
      continue;
    }
    seen.add(key);
    const themeSlug =
      search.theme &&
      search.theme !== OTHER_THEME_ID &&
      validSlugs.has(search.theme)
        ? search.theme
        : null;
    out.push({ query, themeSlug });
  }
  return out;
}

/** Titles built as keyword lists: many hashtags or many separators. */
export function looksLikeKeywordSpam(title: string): boolean {
  const hashtags = title.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  const separators = title.match(/[|•]/g)?.length ?? 0;
  return hashtags >= HASHTAG_SPAM || separators >= SEPARATOR_SPAM;
}

export type DiscoveryExclusions = {
  /** Subscribed, watched or blocked channels. */
  channelIds: ReadonlySet<string>;
  videoIds: ReadonlySet<string>;
};

/**
 * Takes one video at a time from each search in turn: long videos only, from
 * channels the user does not know, one per channel, without keyword spam.
 * Each video says which search found it.
 */
export function pickDiscoveryVideos(
  results: readonly { query: string; videos: readonly UnifiedVideo[] }[],
  exclude: DiscoveryExclusions,
  limit: number,
): UnifiedVideo[] {
  const queues = results.map((result) => ({
    query: result.query,
    videos: result.videos.filter(
      (video) =>
        video.channelId !== undefined &&
        !exclude.channelIds.has(video.channelId) &&
        !exclude.videoIds.has(video.videoId) &&
        !video.isLive &&
        !video.isUpcoming &&
        !isDiscoveryShortVideo(video) &&
        !looksLikeKeywordSpam(video.title),
    ),
    next: 0,
  }));
  const picked: UnifiedVideo[] = [];
  const channels = new Set<string>();
  const videos = new Set<string>();
  let progressed = true;
  while (picked.length < limit && progressed) {
    progressed = false;
    for (const queue of queues) {
      if (picked.length >= limit) break;
      while (queue.next < queue.videos.length) {
        const video = queue.videos[queue.next++] as UnifiedVideo;
        const channelId = video.channelId as string;
        if (channels.has(channelId) || videos.has(video.videoId)) continue;
        channels.add(channelId);
        videos.add(video.videoId);
        picked.push({
          ...video,
          recommendationReason: { kind: "discovery", terms: [queue.query] },
        });
        progressed = true;
        break;
      }
    }
  }
  return picked;
}
