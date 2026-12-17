import type { IncomingMessage } from "node:http";
import https from "node:https";
import type { Readable } from "node:stream";
import { headersForYoutubeUpstream } from "@/lib/youtube-upstream-headers";
import {
  createGoogleEgressAgent,
  googleEgressProxyFromEnv,
} from "@/server/services/google-egress";

/**
 * Ranged reads of a googlevideo file over connections that stay open.
 * Invidious opens a new TLS connection for every `videoplayback` request and
 * probes it with a HEAD first: three round trips before the first byte, about
 * half a second when the video host is far away. A player asks for several
 * ranges per video, so reusing the connection is what makes it start quickly.
 */

const MAX_REDIRECTS = 3;
/** Wait for the response headers; the body then streams at the client's pace. */
const RESPONSE_TIMEOUT_MS = 8_000;
/** Read ahead of the client by this much at most. */
const BODY_BUFFER_BYTES = 512 * 1024;
/**
 * A player drops most of its reads early: Safari reads the head of every
 * fragment of a file before it plays, one request each, and any player drops
 * the read under way on a seek or on the next Short. HTTP/1.1 can only drop a
 * read by closing the connection, and googlevideo offers nothing newer. So a
 * range is asked for in parts, small at first: a dropped read then leaves
 * little to read to the end, which costs less than the next connection would.
 */
const FIRST_PART_BYTES = 256 * 1024;
const MAX_PART_BYTES = 4 * 1024 * 1024;
const DRAIN_MAX_BYTES = 1024 * 1024;
const DRAIN_TIMEOUT_MS = 3_000;

const AGENT_OPTIONS = { keepAlive: true, maxSockets: 32, maxFreeSockets: 16 };

const directAgent = new https.Agent(AGENT_OPTIONS);

/**
 * Google serves a file from the cache it maps the reader's address to, and
 * redirects a read that reaches another cache. This server's IPv4 can be
 * mapped to caches on another continent (a second per request) while its
 * line's IPv6 gets the ones next door. With `GOOGLE_EGRESS_PROXY` set, reads
 * go out over IPv6 through that relay: asked at Google's redirector first,
 * which answers with the nearby cache, then at that cache for as long as it
 * serves the file.
 */
const egressRelay = googleEgressProxyFromEnv(process.env.GOOGLE_EGRESS_PROXY);
const egressAgent = egressRelay
  ? createGoogleEgressAgent(egressRelay, AGENT_OPTIONS)
  : null;
const REDIRECTOR_HOST = "redirector.googlevideo.com";
const NEARBY_KEPT_MS = 10 * 60_000;
const MAX_NEARBY_KEPT = 512;
/** After the relay failed to answer, read directly for this long. */
const EGRESS_PAUSE_MS = 30_000;

const GOOGLEVIDEO_HOST = /^[a-z0-9-]+\.googlevideo\.com$/;

function isGooglevideoHost(hostname: string): boolean {
  return GOOGLEVIDEO_HOST.test(hostname.toLowerCase());
}

/**
 * The googlevideo file behind a `/videoplayback?…&host=…` query, as Invidious
 * reads it. Null without a googlevideo `host`: Invidious then picks the host.
 */
export function googlevideoUrlFromVideoplaybackQuery(
  query: URLSearchParams,
): URL | null {
  const host = query.get("host")?.trim().toLowerCase();
  if (!host || !isGooglevideoHost(host)) return null;
  const params = new URLSearchParams(query);
  params.delete("host");
  return new URL(`https://${host}/videoplayback?${params.toString()}`);
}

/** `bytes=a-b` or `bytes=a-`; null for anything else (several ranges, a suffix). */
export function parseByteRange(
  header: string,
): { start: number; end: number | null } | null {
  const match = /^bytes=(\d+)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : null;
  if (!Number.isSafeInteger(start)) return null;
  if (end !== null && (!Number.isSafeInteger(end) || end < start)) return null;
  return { start, end };
}

function parseContentRange(
  value: string | null,
): { start: number; end: number; total: number } | null {
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(value?.trim() ?? "");
  if (!match) return null;
  const [start, end, total] = [match[1], match[2], match[3]].map(Number);
  if (![start, end, total].every(Number.isSafeInteger)) return null;
  if (end < start || end >= total) return null;
  return { start, end, total };
}

type Attempt =
  | { response: IncomingMessage }
  | { response: null; socketWasReused: boolean };

function get(
  agent: https.Agent,
  target: URL,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Attempt> {
  return new Promise((resolve) => {
    const request = https.get(target, { agent, headers });
    const giveUp = () => request.destroy();
    const timer = setTimeout(giveUp, RESPONSE_TIMEOUT_MS);
    signal.addEventListener("abort", giveUp, { once: true });
    const settle = (attempt: Attempt) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", giveUp);
      resolve(attempt);
    };
    request.on("response", (response) => settle({ response }));
    request.on("error", () =>
      settle({ response: null, socketWasReused: request.reusedSocket }),
    );
    if (signal.aborted) giveUp();
  });
}

function header(response: IncomingMessage, name: string): string | null {
  const value = response.headers[name];
  return typeof value === "string" ? value : null;
}

/** Where a file was found and the connections that reach it. */
type Found = { response: IncomingMessage; url: URL; agent: https.Agent };

/** No file: `answered` tells a refusal from a host that could not be reached. */
type NotFound = { response: null; answered: boolean };

/**
 * One ranged GET, following googlevideo's own redirects. `url` is where the
 * file was found, to ask there directly for what follows.
 */
async function requestRange(
  agent: https.Agent,
  target: URL,
  range: string,
  accept: string | null,
  signal: AbortSignal,
): Promise<Found | NotFound> {
  let url = target;
  let redirects = 0;
  let retried = false;
  for (;;) {
    if (url.protocol !== "https:" || !isGooglevideoHost(url.hostname)) {
      return { response: null, answered: true };
    }
    const headers = headersForYoutubeUpstream({
      range,
      accept,
      targetHostname: url.hostname,
    });
    const attempt = await get(agent, url, headers, signal);
    if (!attempt.response) {
      // The host may close an idle connection just as it is picked again.
      if (attempt.socketWasReused && !retried && !signal.aborted) {
        retried = true;
        continue;
      }
      return { response: null, answered: false };
    }
    const { response } = attempt;
    const status = response.statusCode ?? 0;
    const location = header(response, "location");
    if (status >= 300 && status < 400 && location) {
      response.resume();
      redirects += 1;
      if (redirects > MAX_REDIRECTS) return { response: null, answered: true };
      try {
        url = new URL(location, url);
      } catch {
        return { response: null, answered: true };
      }
      continue;
    }
    if (status !== 200 && status !== 206) {
      response.resume();
      return { response: null, answered: true };
    }
    return { response, url, agent };
  }
}

/** The same file asked at Google's redirector, which names the nearby cache. */
export function redirectorUrlOf(file: URL): URL {
  const url = new URL(file);
  url.hostname = REDIRECTOR_HOST;
  return url;
}

/** Where each file was last found through the relay, by its signed URL. */
const nearbyLocations = new Map<string, { url: URL; until: number }>();
let egressPausedUntil = 0;

function rememberNearby(file: URL, url: URL): void {
  nearbyLocations.delete(file.href);
  if (nearbyLocations.size >= MAX_NEARBY_KEPT) {
    const oldest = nearbyLocations.keys().next().value;
    if (oldest !== undefined) nearbyLocations.delete(oldest);
  }
  nearbyLocations.set(file.href, { url, until: Date.now() + NEARBY_KEPT_MS });
}

/**
 * The range from the cache next door, through the relay. Null without a
 * relay, when it does not answer (reads then go direct for a while) or when
 * Google refuses there.
 */
async function requestNearby(
  file: URL,
  range: string,
  accept: string | null,
  signal: AbortSignal,
): Promise<Found | null> {
  if (!egressAgent || Date.now() < egressPausedUntil) return null;
  const known = nearbyLocations.get(file.href);
  const starts =
    known && known.until > Date.now()
      ? [known.url, redirectorUrlOf(file)]
      : [redirectorUrlOf(file)];
  for (const start of starts) {
    const found = await requestRange(egressAgent, start, range, accept, signal);
    if (found.response) {
      if (start !== known?.url) rememberNearby(file, found.url);
      return found;
    }
    nearbyLocations.delete(file.href);
    if (signal.aborted) return null;
    if (!found.answered) {
      egressPausedUntil = Date.now() + EGRESS_PAUSE_MS;
      return null;
    }
  }
  return null;
}

/** The range from the nearby cache when there is a relay, else from the file's own host. */
async function requestFile(
  file: URL,
  range: string,
  accept: string | null,
  signal: AbortSignal,
): Promise<Found | null> {
  const nearby = await requestNearby(file, range, accept, signal);
  if (nearby || signal.aborted) return nearby;
  const direct = await requestRange(directAgent, file, range, accept, signal);
  return direct.response ? direct : null;
}

/** A stretch of the body: one upstream response and its length when known. */
export type BodyPart = { upstream: Readable; bytes: number | null };

/** Frees the connection of a part nobody reads any more. */
function release(upstream: Readable, bytesLeft: number | null): void {
  if (bytesLeft === null || bytesLeft > DRAIN_MAX_BYTES) {
    upstream.destroy();
    return;
  }
  const timer = setTimeout(() => upstream.destroy(), DRAIN_TIMEOUT_MS);
  upstream.once("close", () => clearTimeout(timer));
  upstream.resume();
}

/**
 * The parts one after the other as a web stream; `nextPart` resolves to null
 * after the last one. When the reader leaves early, a part with little left is
 * read to its end and thrown away, so that its connection can serve the next
 * request; otherwise the connection is closed.
 */
export function bodyFromParts(
  first: BodyPart,
  nextPart: () => Promise<BodyPart | null>,
): ReadableStream<Uint8Array> {
  let current: { upstream: Readable; leave: () => void } | null = null;
  let cancelled = false;
  return new ReadableStream<Uint8Array>(
    {
      start(controller) {
        const attach = (part: BodyPart) => {
          const { upstream } = part;
          let left = part.bytes;
          const onData = (chunk: Buffer) => {
            if (left !== null) left -= chunk.length;
            controller.enqueue(chunk);
            if ((controller.desiredSize ?? 0) <= 0) upstream.pause();
          };
          const onEnd = () => {
            detach();
            current = null;
            nextPart().then(
              (next) => {
                if (cancelled) {
                  if (next) release(next.upstream, next.bytes);
                } else if (next) {
                  attach(next);
                } else {
                  controller.close();
                }
              },
              (error: unknown) => {
                if (!cancelled) controller.error(error);
              },
            );
          };
          const onClose = () => {
            detach();
            current = null;
            controller.error(new Error("googlevideo closed the connection"));
          };
          const detach = () => {
            upstream.off("data", onData);
            upstream.off("end", onEnd);
            upstream.off("close", onClose);
          };
          current = {
            upstream,
            leave: () => {
              detach();
              release(upstream, left);
            },
          };
          // Errors surface through `close`; unhandled, they would throw.
          upstream.on("error", () => {});
          upstream.on("end", onEnd);
          upstream.on("close", onClose);
          upstream.on("data", onData);
          if ((controller.desiredSize ?? 0) <= 0) upstream.pause();
        };
        attach(first);
      },
      pull() {
        current?.upstream.resume();
      },
      cancel() {
        cancelled = true;
        current?.leave();
        current = null;
      },
    },
    new ByteLengthQueuingStrategy({ highWaterMark: BODY_BUFFER_BYTES }),
  );
}

export type GooglevideoStream = {
  status: number;
  contentType: string;
  acceptRanges: string | null;
  contentRange: string | null;
  contentLength: string | null;
  body: ReadableStream<Uint8Array>;
};

/**
 * Opens the range. Null when it is not a plain `bytes=a-b`, or when the host
 * refuses or cannot be reached: the caller falls back to Invidious, which has
 * its own ways around a refused request.
 */
export async function openGooglevideoStream(
  target: URL,
  request: { range: string; accept: string | null },
  signal: AbortSignal,
): Promise<GooglevideoStream | null> {
  const wanted = parseByteRange(request.range);
  if (!wanted) return null;
  const partEnd = (start: number, size: number, last: number | null) =>
    Math.min(start + size - 1, last ?? Number.MAX_SAFE_INTEGER);

  // A range no longer than a part is a piece the player means to read whole,
  // such as one fragment: one request for it.
  const whole =
    wanted.end !== null && wanted.end - wanted.start < MAX_PART_BYTES;
  const firstBytes = whole ? MAX_PART_BYTES : FIRST_PART_BYTES;
  const opened = await requestFile(
    target,
    `bytes=${wanted.start}-${partEnd(wanted.start, firstBytes, wanted.end)}`,
    request.accept,
    signal,
  );
  if (!opened) return null;
  const { response, url, agent } = opened;
  const status = response.statusCode ?? 0;
  const contentLength = header(response, "content-length");
  const length = contentLength === null ? Number.NaN : Number(contentLength);
  const firstPart: BodyPart = {
    upstream: response,
    bytes: Number.isFinite(length) ? length : null,
  };
  const common = {
    status,
    contentType: header(response, "content-type") ?? "",
    acceptRanges: header(response, "accept-ranges"),
  };

  const served = parseContentRange(header(response, "content-range"));
  if (status !== 206 || !served || served.start !== wanted.start) {
    // Not the part asked for: hand over the answer as it is.
    return {
      ...common,
      contentRange: header(response, "content-range"),
      contentLength,
      body: bodyFromParts(firstPart, async () => null),
    };
  }

  const last = Math.min(wanted.end ?? served.total - 1, served.total - 1);
  let position = served.end + 1;
  let partBytes = FIRST_PART_BYTES;
  // The body sees its reader leave; nothing else stops a part on its way.
  const neverAborted = new AbortController().signal;
  const nextPart = async (): Promise<BodyPart | null> => {
    if (position > last) return null;
    partBytes = Math.min(partBytes * 2, MAX_PART_BYTES);
    const next = await requestRange(
      agent,
      url,
      `bytes=${position}-${partEnd(position, partBytes, last)}`,
      request.accept,
      neverAborted,
    );
    const range = next.response
      ? parseContentRange(header(next.response, "content-range"))
      : null;
    if (
      !next.response ||
      !range ||
      range.start !== position ||
      range.end > last
    ) {
      next.response?.destroy();
      throw new Error("googlevideo did not continue the range");
    }
    position = range.end + 1;
    return { upstream: next.response, bytes: range.end - range.start + 1 };
  };

  return {
    ...common,
    contentRange: `bytes ${wanted.start}-${last}/${served.total}`,
    contentLength: String(last - wanted.start + 1),
    body: bodyFromParts(firstPart, nextPart),
  };
}
