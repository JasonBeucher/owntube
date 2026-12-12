import { decodeHtmlEntities } from "@/lib/watch-rich-text";

/** One watch from a Takeout history export. */
export type TakeoutWatch = {
  videoId: string;
  channelId: string | null;
  videoTitle: string | null;
  channelName: string | null;
  /** Unix seconds. */
  watchedAt: number;
  /**
   * The same watch as imports before time zones were read stored it: the
   * local time of an HTML export taken as UTC. Present only when it differs,
   * so a new import recognizes those rows instead of adding them again.
   */
  legacyWatchedAt?: number;
};

const VIDEO_LINK_PATTERNS = [
  /[?&]v=([a-zA-Z0-9_-]{11})/,
  /\/shorts\/([a-zA-Z0-9_-]{11})/,
  /youtu\.be\/([a-zA-Z0-9_-]{11})/,
];

export function videoIdFromUrl(url: string): string | null {
  for (const pattern of VIDEO_LINK_PATTERNS) {
    const id = url.match(pattern)?.[1];
    if (id) return id;
  }
  return null;
}

function channelIdFromUrl(url: string): string | null {
  return url.match(/\/channel\/([A-Za-z0-9_-]{10,64})/)?.[1] ?? null;
}

/**
 * Ads watched on YouTube are listed in the history (and in the search
 * history) with a detail naming Google's ads, in the account's language.
 */
const AD_MARKER =
  /google ads|annonces google|anuncios de google|google-anzeigen|annunci (?:di )?google|anúncios do google/i;

/**
 * The JSON export prefixes every title with "Watched", in the account's
 * language; the HTML export keeps the bare title in the link.
 */
const JSON_TITLE_PREFIXES = [
  "Watched ",
  "Vous avez regardé ",
  "Has visto ",
  "Hai guardato ",
  "Assistiu a ",
];
const JSON_TITLE_SUFFIXES = [" angesehen"];

function stripWatchedWording(title: string): string {
  for (const prefix of JSON_TITLE_PREFIXES) {
    if (title.startsWith(prefix)) return title.slice(prefix.length);
  }
  for (const suffix of JSON_TITLE_SUFFIXES) {
    if (title.endsWith(suffix)) return title.slice(0, -suffix.length);
  }
  return title;
}

/** A title the export replaced by the link itself, for an unavailable video. */
function cleanTitle(raw: string | null | undefined): string | null {
  const title = raw?.replace(/\s+/g, " ").trim();
  if (!title || /^https?:\/\//.test(title)) return null;
  return title.slice(0, 300);
}

function cleanChannelName(raw: string | null | undefined): string | null {
  const name = raw?.replace(/\s+/g, " ").trim();
  return name ? name.slice(0, 200) : null;
}

const MONTHS: Record<string, number> = {
  jan: 0,
  janv: 0,
  january: 0,
  janvier: 0,
  feb: 1,
  fev: 1,
  fevr: 1,
  february: 1,
  fevrier: 1,
  mar: 2,
  mars: 2,
  march: 2,
  apr: 3,
  avr: 3,
  april: 3,
  avril: 3,
  may: 4,
  mai: 4,
  jun: 5,
  juin: 5,
  june: 5,
  jul: 6,
  juil: 6,
  july: 6,
  juillet: 6,
  aug: 7,
  aou: 7,
  aout: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  septembre: 8,
  oct: 9,
  october: 9,
  octobre: 9,
  nov: 10,
  november: 10,
  novembre: 10,
  dec: 11,
  december: 11,
  decembre: 11,
};

/** Hours ahead of UTC for the zone abbreviations Takeout prints. */
const ZONE_OFFSETS: Record<string, number> = {
  utc: 0,
  gmt: 0,
  wet: 0,
  west: 1,
  bst: 1,
  cet: 1,
  mez: 1,
  cest: 2,
  mesz: 2,
  eet: 2,
  eest: 3,
  est: -5,
  edt: -4,
  cst: -6,
  cdt: -5,
  mst: -7,
  mdt: -6,
  pst: -8,
  pdt: -7,
};

function zoneOffsetHours(token: string | undefined): number {
  if (!token) return 0;
  const named = ZONE_OFFSETS[token];
  if (named !== undefined) return named;
  const numeric = token.match(/^(?:utc|gmt)([+-])(\d{1,2})(?::?(\d{2}))?$/);
  if (!numeric) return 0;
  const hours = Number(numeric[2]) + (numeric[3] ? Number(numeric[3]) / 60 : 0);
  return numeric[1] === "-" ? -hours : hours;
}

type HtmlDate = { watchedAt: number; legacyWatchedAt?: number };

/**
 * Dates of the HTML export, written in the account's language with the zone
 * of the export ("26 avr. 2026, 15:15:48 CEST", "Apr 26, 2026, 3:15:48 PM
 * CEST", "26.04.2026, 15:15:48 MESZ").
 */
export function parseTakeoutHtmlDate(raw: string): HtmlDate | null {
  const text = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[,.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const time = text.match(
    /(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\s?m\b)?(?:\s+([a-z]+(?:[+-]\d{1,2}(?::?\d{2})?)?))?/,
  );
  if (!time || time.index === undefined) return null;
  const datePart = text.slice(0, time.index);

  let day: number;
  let month: number | undefined;
  let year: number;
  const dayFirst = datePart.match(/(\d{1,2}) ([a-z]+) (\d{4})/);
  const monthFirst = datePart.match(/([a-z]+) (\d{1,2}) (\d{4})/);
  const numeric = datePart.match(/(\d{1,2}) (\d{1,2}) (\d{4})/);
  if (dayFirst) {
    day = Number(dayFirst[1]);
    month = MONTHS[dayFirst[2] ?? ""];
    year = Number(dayFirst[3]);
  } else if (monthFirst) {
    month = MONTHS[monthFirst[1] ?? ""];
    day = Number(monthFirst[2]);
    year = Number(monthFirst[3]);
  } else if (numeric) {
    day = Number(numeric[1]);
    month = Number(numeric[2]) - 1;
    year = Number(numeric[3]);
  } else {
    return null;
  }
  if (month === undefined || month < 0 || month > 11) return null;

  let hour = Number(time[1]);
  const meridiem = time[4];
  if (meridiem === "p" && hour < 12) hour += 12;
  if (meridiem === "a" && hour === 12) hour = 0;
  const local =
    Date.UTC(year, month, day, hour, Number(time[2]), Number(time[3] ?? 0)) /
    1000;
  if (!Number.isFinite(local)) return null;

  const offset = zoneOffsetHours(time[5]);
  const watchedAt = Math.round(local - offset * 3600);
  return watchedAt === local
    ? { watchedAt }
    : { watchedAt, legacyWatchedAt: local };
}

const CONTENT_CELL =
  /<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">([\s\S]*?)<\/div>/;
const CONTENT_CELLS = new RegExp(CONTENT_CELL.source, "g");
const OUTER_CELL = '<div class="outer-cell';
const LINK = /<a href="([^"]+)">([\s\S]*?)<\/a>/g;

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function watchFromHtmlCell(body: string): TakeoutWatch | null {
  let videoId: string | null = null;
  let videoTitle: string | null = null;
  let channelId: string | null = null;
  let channelName: string | null = null;
  for (const link of body.matchAll(LINK)) {
    const href = decodeHtmlEntities(link[1] ?? "");
    if (!videoId) {
      const id = videoIdFromUrl(href);
      if (id) {
        videoId = id;
        videoTitle = cleanTitle(stripTags(link[2] ?? ""));
        continue;
      }
    }
    if (!channelId) {
      const id = channelIdFromUrl(href);
      if (id) {
        channelId = id;
        channelName = cleanChannelName(stripTags(link[2] ?? ""));
      }
    }
  }
  if (!videoId) return null;

  // The date is the cell's last line.
  const lines = body
    .split(/<br\s*\/?>/)
    .map(stripTags)
    .filter((line) => /\d/.test(line));
  const date = parseTakeoutHtmlDate(lines.at(-1) ?? "");
  if (!date) return null;
  return { videoId, channelId, videoTitle, channelName, ...date };
}

/**
 * watch-history.html: one outer cell per activity, its first content cell
 * holding the video, the channel and the date, its caption marking ads.
 */
export function parseTakeoutHistoryHtml(html: string): TakeoutWatch[] {
  const watches: TakeoutWatch[] = [];
  const cells = html.includes(OUTER_CELL)
    ? html.split(OUTER_CELL).slice(1)
    : Array.from(html.matchAll(CONTENT_CELLS), (match) => match[0]);
  for (const cell of cells) {
    if (AD_MARKER.test(cell)) continue;
    const body = cell.match(CONTENT_CELL)?.[1];
    if (!body) continue;
    const watch = watchFromHtmlCell(body);
    if (watch) watches.push(watch);
  }
  return dedupeWatches(watches);
}

type JsonActivity = {
  title?: unknown;
  titleUrl?: unknown;
  subtitles?: unknown;
  time?: unknown;
  details?: unknown;
};

function isAdActivity(activity: JsonActivity): boolean {
  return (
    Array.isArray(activity.details) &&
    activity.details.some(
      (detail) =>
        typeof detail?.name === "string" && AD_MARKER.test(detail.name),
    )
  );
}

/** watch-history.json: an array of activities, the video in `titleUrl`. */
export function parseTakeoutHistoryJson(
  entries: readonly unknown[],
): TakeoutWatch[] {
  const watches: TakeoutWatch[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const activity = entry as JsonActivity;
    if (isAdActivity(activity)) continue;
    const titleUrl =
      typeof activity.titleUrl === "string" ? activity.titleUrl : "";
    const videoId = videoIdFromUrl(titleUrl);
    if (!videoId) continue;
    const time =
      typeof activity.time === "string" ? Date.parse(activity.time) : NaN;
    if (!Number.isFinite(time)) continue;

    const channel = Array.isArray(activity.subtitles)
      ? (activity.subtitles[0] as { name?: unknown; url?: unknown } | undefined)
      : undefined;
    const channelUrl = typeof channel?.url === "string" ? channel.url : "";
    watches.push({
      videoId,
      channelId: channelIdFromUrl(channelUrl),
      videoTitle: cleanTitle(
        typeof activity.title === "string"
          ? stripWatchedWording(activity.title)
          : null,
      ),
      channelName: cleanChannelName(
        typeof channel?.name === "string" ? channel.name : null,
      ),
      watchedAt: Math.floor(time / 1000),
    });
  }
  return dedupeWatches(watches);
}

/** The same video at the same second, listed twice, is one watch. */
function dedupeWatches(watches: TakeoutWatch[]): TakeoutWatch[] {
  const seen = new Set<string>();
  return watches.filter((watch) => {
    const key = `${watch.videoId}:${watch.watchedAt}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
