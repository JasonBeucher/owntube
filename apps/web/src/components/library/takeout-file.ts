import {
  looksLikeYoutubeChannelId,
  normalizeYoutubeChannelId,
} from "@/lib/youtube-channel-id";

/** What a Google Takeout file holds, counted the way the import reads it. */
export type TakeoutContent =
  | { kind: "history"; videos: number }
  | { kind: "subscriptions"; channels: number };

export type TakeoutRead =
  | { ok: true; content: TakeoutContent }
  | { ok: false; error: string };

const WATCH_LINK_PATTERNS = [
  /[?&]v=([a-zA-Z0-9_-]{11})/,
  /\/shorts\/([a-zA-Z0-9_-]{11})/,
  /youtu\.be\/([a-zA-Z0-9_-]{11})/,
];

function hasVideoLink(url: string): boolean {
  return WATCH_LINK_PATTERNS.some((pattern) => pattern.test(url));
}

/** Watch-history.html: one entry per content cell, its first link the video. */
function countHtmlVideos(html: string): number {
  const blocks = html.matchAll(
    /<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">([\s\S]*?)<\/div>/g,
  );
  let count = 0;
  for (const block of blocks) {
    const links = [...(block[1] ?? "").matchAll(/<a href="([^"]+)">/g)];
    // The import skips entries without a channel link (deleted videos).
    if (links.length >= 2 && hasVideoLink(links[0]?.[1] ?? "")) count += 1;
  }
  return count;
}

/** Watch-history.json: an array of entries, each with the video in `titleUrl`. */
function countJsonVideos(entries: readonly unknown[]): number {
  let count = 0;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const titleUrl = (entry as { titleUrl?: unknown }).titleUrl;
    if (typeof titleUrl === "string" && hasVideoLink(titleUrl)) count += 1;
  }
  return count;
}

/** Subscriptions.csv: one channel per line, its id in a cell or a channel URL. */
function countCsvChannels(csv: string): number {
  const ids = new Set<string>();
  for (const line of csv.split(/\r?\n/)) {
    const fromUrl = line.match(
      /youtube\.com\/channel\/([A-Za-z0-9_-]{10,64})/i,
    )?.[1];
    const candidates = fromUrl
      ? [fromUrl]
      : line.split(",").map((cell) => cell.replace(/^\s*"+|"+\s*$/g, ""));
    for (const candidate of candidates) {
      const id = normalizeYoutubeChannelId(candidate);
      if (looksLikeYoutubeChannelId(id)) {
        ids.add(id);
        break;
      }
    }
  }
  return ids.size;
}

const NOT_TAKEOUT =
  "This doesn't look like a Google Takeout file. Pick watch-history.json, watch-history.html or subscriptions.csv.";

/**
 * Recognizes the Takeout file a viewer picked and counts what it holds, so
 * they can check it before importing. The server parses it again on import.
 */
export function readTakeoutFile(text: string): TakeoutRead {
  const trimmed = text.replace(/^﻿/, "").trim();
  if (trimmed.length === 0) return { ok: false, error: "This file is empty." };

  if (trimmed.startsWith("<") || trimmed.includes('<div class="content-cell')) {
    const videos = countHtmlVideos(trimmed);
    return videos > 0
      ? { ok: true, content: { kind: "history", videos } }
      : { ok: false, error: "No watched videos were found in this file." };
  }

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return {
        ok: false,
        error: "This file is damaged or incomplete: it isn't valid JSON.",
      };
    }
    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        error:
          "This JSON file isn't a Takeout watch history. To restore an owntube backup, use Settings.",
      };
    }
    const videos = countJsonVideos(parsed);
    return videos > 0
      ? { ok: true, content: { kind: "history", videos } }
      : { ok: false, error: "No watched videos were found in this file." };
  }

  const channels = countCsvChannels(trimmed);
  return channels > 0
    ? { ok: true, content: { kind: "subscriptions", channels } }
    : { ok: false, error: NOT_TAKEOUT };
}
