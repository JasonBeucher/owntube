import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { linkableChannelId } from "@/components/library/library-format";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoThumbnail } from "@/components/ui/video-card";
import { cn } from "@/lib/utils";

export function watchHref(videoId: string): string {
  return `/watch/${encodeURIComponent(videoId)}`;
}

/**
 * The channel for a meta line: a link when its id is known, plain text
 * otherwise, or nothing when neither the name nor the id is.
 */
export function channelPart(
  channelId: string | null,
  channelName: string | null,
): ReactNode {
  const trimmed = channelName?.trim() || null;
  // The API falls back to the id for the name, placeholder included.
  const name = trimmed === channelId ? null : trimmed;
  const id = linkableChannelId(channelId);
  if (!id) return name;
  return (
    <Link
      href={`/channel/${encodeURIComponent(id)}`}
      className="hover:text-fg hover:underline"
    >
      {name ?? <span className="font-mono">{id}</span>}
    </Link>
  );
}

/** Meta parts joined by " · ", the empty ones left out. */
export function MetaLine({ parts }: { parts: readonly ReactNode[] }) {
  const shown = parts.filter((part) => part != null && part !== "");
  return (
    <>
      {shown.map((part, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a row's parts keep a fixed order.
        <Fragment key={index}>
          {index > 0 ? " · " : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/**
 * One video in a list of My owntube: what comes first (time, position),
 * the still, the title and a meta line, then the row's actions.
 */
export function LibraryVideoRow({
  videoId,
  title,
  thumbnailUrl,
  leading,
  meta,
  progress,
  actions,
}: {
  videoId: string;
  /** Null for rows saved before titles were stored: the id stands in. */
  title: string | null;
  thumbnailUrl?: string;
  leading?: ReactNode;
  meta?: ReactNode;
  /** 0..1, drawn along the still's bottom edge. */
  progress?: number | null;
  actions: ReactNode;
}) {
  const href = watchHref(videoId);
  return (
    <li className="flex items-center gap-3 rounded-panel bg-surface p-2 sm:gap-4">
      {leading}
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className="w-28 shrink-0 sm:w-36"
      >
        <VideoThumbnail
          video={{ videoId, title: title ?? videoId, thumbnailUrl }}
          className="rounded-[6px]"
        >
          {progress ? (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[3px] bg-white/30"
            >
              <span
                className="block h-full bg-accent"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </span>
          ) : null}
        </VideoThumbnail>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={href}
          className={cn(
            "clamp-2 text-md leading-snug font-semibold hover:underline",
            !title && "font-mono text-sm",
          )}
        >
          {title ?? videoId}
        </Link>
        {meta ? (
          <div className="truncate text-sm text-muted">{meta}</div>
        ) : null}
      </div>
      <div className="shrink-0">{actions}</div>
    </li>
  );
}

/** The position of a video in a playlist, before its still. */
export function RowIndex({ value }: { value: number }) {
  return (
    <span className="w-6 shrink-0 text-center text-sm text-muted tabular-nums sm:w-8">
      {value}
    </span>
  );
}

const ROW_SKELETON_KEYS = ["a", "b", "c", "d", "e", "f"] as const;

export function LibraryRowsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul aria-hidden="true" className="flex flex-col gap-1.5">
      {ROW_SKELETON_KEYS.slice(0, count).map((key) => (
        <li
          key={key}
          className="flex items-center gap-3 rounded-panel bg-surface p-2 sm:gap-4"
        >
          <Skeleton className="aspect-video w-28 shrink-0 rounded-[6px] sm:w-36" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-4/5 rounded-badge" />
            <Skeleton className="h-3.5 w-2/5 rounded-badge" />
          </div>
        </li>
      ))}
    </ul>
  );
}
