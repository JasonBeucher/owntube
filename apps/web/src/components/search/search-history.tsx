"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { watchHref } from "@/components/home/home-rails";
import {
  buildHistoryMatches,
  type HistoryMatch,
  type HistoryMatchRow,
} from "@/components/search/search-results";
import { Button } from "@/components/ui/button";
import { VideoThumbnail } from "@/components/ui/video-card";

/** Rows shown before "Show more". */
const ROWS_SHOWN = 4;

function HistoryMatchRowLink({ match }: { match: HistoryMatch }) {
  return (
    <Link
      href={watchHref(match.videoId)}
      className="flex items-center gap-4 rounded-panel bg-surface p-2.5 transition-colors hover:bg-raised"
    >
      <VideoThumbnail
        video={{
          videoId: match.videoId,
          title: match.title,
          thumbnailUrl: match.thumbnailUrl,
        }}
        className="w-28 shrink-0 sm:w-32"
      >
        {match.progress !== null ? (
          <span
            aria-hidden="true"
            className="absolute inset-x-1.5 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/30"
          >
            <span
              className="block h-full rounded-full bg-accent"
              style={{ width: `${Math.round(match.progress * 100)}%` }}
            />
          </span>
        ) : null}
      </VideoThumbnail>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="clamp-2 text-md leading-snug font-semibold">
          {match.title}
        </span>
        <span className="clamp-2 text-sm text-muted">{match.meta}</span>
      </span>
    </Link>
  );
}

/**
 * Videos the viewer has watched whose title or channel matches the search,
 * from this server's history. Hidden when nothing matches.
 */
export function SearchHistory({ rows }: { rows: readonly HistoryMatchRow[] }) {
  const [expanded, setExpanded] = useState(false);
  const matches = useMemo(() => buildHistoryMatches(rows), [rows]);
  if (matches.length === 0) return null;
  const shown = expanded ? matches : matches.slice(0, ROWS_SHOWN);
  const hidden = matches.length - shown.length;

  return (
    <section
      aria-labelledby="search-history-title"
      className="flex max-w-[880px] flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <h2
          id="search-history-title"
          className="font-display text-h2 font-bold"
        >
          In your history
        </h2>
        <span className="text-sm text-muted">Videos you've watched</span>
      </div>
      <ul className="flex flex-col gap-2">
        {shown.map((match) => (
          <li key={match.videoId}>
            <HistoryMatchRowLink match={match} />
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => setExpanded(true)}
        >
          Show {hidden} more
        </Button>
      ) : null}
    </section>
  );
}
