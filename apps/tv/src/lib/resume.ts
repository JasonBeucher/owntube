import { useEffect, useMemo, useRef, useState } from "react";
import { api, type UnifiedVideo } from "@/lib/api";
import { type Tag, useQuery, useTagsVersion } from "@/lib/query";

export type ResumeEntry = {
  positionSeconds: number;
  videoDurationSeconds: number;
  completed: boolean;
};

/** Below/above these, starting over is what the viewer wants. */
const RESUME_MIN_SECONDS = 20;
const RESUME_TAIL_SECONDS = 25;

/**
 * Shorts loop instead of ending, so they'd always look "unfinished".
 * ponytail: history.list doesn't expose `isShort`; duration is the proxy
 * (Shorts are ≤ 3 min). Select `isShort` server-side if long-form clips
 * under 3 minutes start going missing from the shelf.
 */
const SHORTS_MAX_SECONDS = 180;

/** `history.resumePositions` caps one batch at 200 ids. */
const BATCH = 200;
const HISTORY_TAGS: readonly Tag[] = ["history"];

/** Where playback should start, or 0 to start from the beginning. */
export function resumeStart(entry: ResumeEntry | undefined): number {
  if (!entry || entry.completed) return 0;
  const { positionSeconds, videoDurationSeconds } = entry;
  if (positionSeconds < RESUME_MIN_SECONDS) return 0;
  if (
    videoDurationSeconds > 0 &&
    positionSeconds > videoDurationSeconds - RESUME_TAIL_SECONDS
  ) {
    return 0;
  }
  return positionSeconds;
}

/** 0..1 for the card progress bar, or null when nothing worth drawing. */
export function resumeFraction(entry: ResumeEntry | undefined): number | null {
  if (!entry) return null;
  if (entry.completed) return 1;
  if (entry.videoDurationSeconds <= 0) return null;
  const fraction = entry.positionSeconds / entry.videoDurationSeconds;
  return fraction >= 0.02 ? Math.min(1, fraction) : null;
}

/**
 * Resume positions for the cards on screen. Only asks for ids it has not
 * asked about yet, since feeds keep appending pages; watching something
 * ("history" invalidated) asks again for every card, and failed ids are
 * asked again on the next change.
 */
export function useResumeMap(
  videos: UnifiedVideo[],
): ReadonlyMap<string, ResumeEntry> {
  const [map, setMap] = useState<ReadonlyMap<string, ResumeEntry>>(new Map());
  const historyVersion = useTagsVersion(HISTORY_TAGS);
  const askedRef = useRef({ version: historyVersion, ids: new Set<string>() });

  useEffect(() => {
    if (askedRef.current.version !== historyVersion) {
      askedRef.current = { version: historyVersion, ids: new Set() };
    }
    const asked = askedRef.current.ids;
    const pending = videos
      .map((video) => video.videoId)
      .filter((id) => !asked.has(id))
      .slice(0, BATCH);
    if (pending.length === 0) return;
    for (const id of pending) asked.add(id);
    api.history.resumePositions
      .query({ videoIds: pending })
      .then((rows) => {
        setMap((previous) => {
          if (rows.length === 0 && !pending.some((id) => previous.has(id))) {
            return previous;
          }
          const next = new Map(previous);
          // Ids without a row lost their progress (history removed).
          for (const id of pending) next.delete(id);
          for (const row of rows) next.set(row.videoId, row);
          return next;
        });
      })
      .catch(() => {
        for (const id of pending) asked.delete(id);
      });
  }, [videos, historyVersion]);

  return map;
}

export type ContinueWatching = {
  videos: UnifiedVideo[];
  /** Progress straight from the history rows the shelf is built from. */
  resume: ReadonlyMap<string, ResumeEntry>;
};

/** Signed-in "Continue watching": unfinished, recently watched videos. */
export function useContinueWatching(): ContinueWatching {
  const query = useQuery(
    () => api.history.list.query({ page: 1, pageSize: 40 }),
    [],
    HISTORY_TAGS,
  );
  return useMemo(() => {
    // History keeps one row per watch session; only the latest one counts.
    const seen = new Set<string>();
    const rows = (query.data ?? [])
      .filter((row) => {
        if (seen.has(row.videoId)) return false;
        seen.add(row.videoId);
        if (row.videoDurationSeconds <= SHORTS_MAX_SECONDS) return false;
        return resumeStart({ ...row, completed: row.completed === 1 }) > 0;
      })
      .slice(0, 16);
    return {
      videos: rows.map((row) => ({
        videoId: row.videoId,
        title: row.videoTitle,
        channelId: row.channelId,
        channelName: row.channelName,
        thumbnailUrl: row.thumbnailUrl,
        durationSeconds: row.videoDurationSeconds || undefined,
      })),
      resume: new Map(
        rows.map((row) => [
          row.videoId,
          {
            positionSeconds: row.positionSeconds,
            videoDurationSeconds: row.videoDurationSeconds,
            completed: row.completed === 1,
          },
        ]),
      ),
    };
  }, [query.data]);
}
