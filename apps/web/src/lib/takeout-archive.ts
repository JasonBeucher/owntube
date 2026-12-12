import {
  parseTakeoutHistoryHtml,
  parseTakeoutHistoryJson,
  type TakeoutWatch,
} from "@/lib/takeout-history";
import {
  isWatchLaterPlaylist,
  parseTakeoutPlaylistCsv,
  parseTakeoutSubscriptionsCsv,
  type TakeoutPlaylist,
  type TakeoutPlaylistVideo,
} from "@/lib/takeout-lists";
import { listZipEntries, readZipEntryText } from "@/lib/takeout-zip";

/** Everything a Takeout export holds that owntube can import. */
export type TakeoutBundle = {
  history: TakeoutWatch[];
  subscriptions: string[];
  playlists: TakeoutPlaylist[];
  watchLater: TakeoutPlaylistVideo[];
};

export type TakeoutSource = { path: string; text: string };

export class TakeoutReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TakeoutReadError";
  }
}

const READABLE_EXTENSION = /\.(json|html?|csv)$/i;
/**
 * My Activity lists the same watches as the YouTube folder, in another
 * shape; reading both would count them twice.
 */
const MY_ACTIVITY_FOLDER =
  /^(my activity|mon activité|mi actividad|meine aktivitäten|le mie attività|minha atividade)$/i;
/** Larger entries are uploaded videos or other media, never import data. */
const MAX_ENTRY_BYTES = 512 * 1024 * 1024;

function isImportCandidate(path: string): boolean {
  if (!READABLE_EXTENSION.test(path)) return false;
  return !path
    .split("/")
    .some((segment) => MY_ACTIVITY_FOLDER.test(segment.normalize("NFC")));
}

type Parsed =
  | { kind: "history"; watches: TakeoutWatch[] }
  | { kind: "subscriptions"; channelIds: string[] }
  | { kind: "playlist"; playlist: TakeoutPlaylist }
  | null;

function parseSource({ path, text }: TakeoutSource): Parsed {
  const trimmed = text.replace(/^﻿/, "").trim();
  if (trimmed.length === 0) return null;

  if (trimmed.startsWith("<") || trimmed.includes('<div class="content-cell')) {
    const watches = parseTakeoutHistoryHtml(trimmed);
    return watches.length > 0 ? { kind: "history", watches } : null;
  }

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return null;
    }
    if (!Array.isArray(parsed)) return null;
    const watches = parseTakeoutHistoryJson(parsed);
    return watches.length > 0 ? { kind: "history", watches } : null;
  }

  const playlist = parseTakeoutPlaylistCsv(path, trimmed);
  if (playlist) return { kind: "playlist", playlist };
  const channelIds = parseTakeoutSubscriptionsCsv(trimmed);
  return channelIds.length > 0 ? { kind: "subscriptions", channelIds } : null;
}

/**
 * Sorts the files of an export by what they hold. Files that hold nothing
 * to import (search history, comments, channel settings…) are left out.
 */
export function buildTakeoutBundle(
  sources: readonly TakeoutSource[],
): TakeoutBundle {
  const history = new Map<string, TakeoutWatch>();
  const subscriptions = new Set<string>();
  const playlists = new Map<string, Map<string, TakeoutPlaylistVideo>>();
  const watchLater = new Map<string, TakeoutPlaylistVideo>();

  for (const source of sources) {
    const parsed = parseSource(source);
    if (!parsed) continue;
    if (parsed.kind === "history") {
      for (const watch of parsed.watches) {
        history.set(`${watch.videoId}:${watch.watchedAt}`, watch);
      }
    } else if (parsed.kind === "subscriptions") {
      for (const channelId of parsed.channelIds) subscriptions.add(channelId);
    } else {
      const { name, videos } = parsed.playlist;
      let target = watchLater;
      if (!isWatchLaterPlaylist(name)) {
        target = playlists.get(name) ?? new Map();
        playlists.set(name, target);
      }
      for (const video of videos) {
        if (!target.has(video.videoId)) target.set(video.videoId, video);
      }
    }
  }

  return {
    history: [...history.values()],
    subscriptions: [...subscriptions],
    playlists: [...playlists].map(([name, videos]) => ({
      name,
      videos: [...videos.values()],
    })),
    watchLater: [...watchLater.values()],
  };
}

function isZip(file: File): boolean {
  return /\.zip$/i.test(file.name) || file.type === "application/zip";
}

async function sourcesFromZip(file: File): Promise<TakeoutSource[]> {
  let entries: Awaited<ReturnType<typeof listZipEntries>>;
  try {
    entries = await listZipEntries(file);
  } catch {
    throw new TakeoutReadError(
      `${file.name} couldn't be opened. It may be damaged or incomplete.`,
    );
  }
  const sources: TakeoutSource[] = [];
  for (const entry of entries) {
    if (
      entry.encrypted ||
      entry.uncompressedSize > MAX_ENTRY_BYTES ||
      !isImportCandidate(entry.path)
    ) {
      continue;
    }
    try {
      sources.push({
        path: entry.path,
        text: await readZipEntryText(file, entry),
      });
    } catch {
      throw new TakeoutReadError(
        `${file.name} couldn't be read. It may be damaged or incomplete.`,
      );
    }
  }
  return sources;
}

/**
 * Reads what the viewer picked: Takeout .zip archives (every part of a split
 * export), or files taken out of one. Only the import data is read from an
 * archive, so its uploaded videos don't have to fit in memory.
 */
export async function readTakeoutFiles(
  files: readonly File[],
): Promise<TakeoutBundle> {
  const sources: TakeoutSource[] = [];
  for (const file of files) {
    if (isZip(file)) {
      sources.push(...(await sourcesFromZip(file)));
    } else if (/\.(tgz|gz|tar)$/i.test(file.name)) {
      throw new TakeoutReadError(
        `${file.name} is a .tgz archive, which can't be read here. Export again as .zip, or pick the files inside it.`,
      );
    } else {
      sources.push({ path: file.name, text: await file.text() });
    }
  }
  return buildTakeoutBundle(sources);
}

export function isEmptyTakeoutBundle(bundle: TakeoutBundle): boolean {
  return (
    bundle.history.length === 0 &&
    bundle.subscriptions.length === 0 &&
    bundle.playlists.length === 0 &&
    bundle.watchLater.length === 0
  );
}
