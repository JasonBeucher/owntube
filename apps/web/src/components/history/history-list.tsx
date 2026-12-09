"use client";

import type { inferRouterOutputs } from "@trpc/server";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatDuration } from "@/lib/video-display";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/react";

type HistoryItem = inferRouterOutputs<AppRouter>["history"]["list"][number];

type HistoryListProps = {
  /** First unfiltered page, rendered on the server with the same `pageSize`. */
  initialItems: HistoryItem[];
  pageSize: number;
};

export function HistoryList({ initialItems, pageSize }: HistoryListProps) {
  const utils = trpc.useUtils();
  const hydrated = useHydrated();
  const [initialItemsLoadedAt] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<HistoryItem[]>(initialItems);
  const appliedQueryRef = useRef("");

  useEffect(() => {
    const t = window.setTimeout(() => {
      const nextQuery = query.trim();
      if (appliedQueryRef.current === nextQuery) return;
      appliedQueryRef.current = nextQuery;
      setDebouncedQuery(nextQuery);
      setPage(1);
      setItems([]);
    }, 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const listQuery = trpc.history.list.useQuery(
    {
      page,
      pageSize,
      q: debouncedQuery || undefined,
    },
    {
      placeholderData: (prev) => prev,
      initialData: page === 1 && !debouncedQuery ? initialItems : undefined,
      initialDataUpdatedAt: initialItemsLoadedAt,
    },
  );

  useEffect(() => {
    // Placeholder data belongs to the previous input (e.g. unfiltered rows while
    // a search loads), so it must never land in the list.
    if (!listQuery.data || listQuery.isPlaceholderData) return;
    setItems((prev) => {
      if (page === 1) return listQuery.data;
      const seen = new Set(prev.map((x) => x.id));
      return [...prev, ...listQuery.data.filter((x) => !seen.has(x.id))];
    });
  }, [listQuery.data, listQuery.isPlaceholderData, page]);

  const deleteMutation = trpc.history.softDelete.useMutation({
    onSuccess: async (_, vars) => {
      setItems((prev) => prev.filter((item) => item.id !== vars.id));
      await utils.history.list.invalidate();
    },
  });

  const hasMore = items.length > 0 && (listQuery.data?.length ?? 0) >= pageSize;
  const isSearching = debouncedQuery.length > 0;
  const title = useMemo(() => {
    if (!isSearching) return "Your history";
    return `Results for "${debouncedQuery}"`;
  }, [debouncedQuery, isSearching]);

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <Input
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder="Search by title or channel"
          className="sm:w-80"
          aria-label="Search history"
        />
      </div>

      {items.length === 0 && listQuery.isFetching ? (
        <p className="text-sm text-[hsl(var(--muted-foreground))]">Loading…</p>
      ) : null}

      {items.length === 0 && !listQuery.isFetching ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
          {isSearching ? "No matches in history." : "No history yet."}
        </p>
      ) : null}

      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-lg border p-3">
            <div className="flex items-start gap-3">
              <Link
                href={`/watch/${encodeURIComponent(item.videoId)}`}
                className="block shrink-0"
              >
                <div className="relative aspect-video w-44 overflow-hidden rounded-lg bg-[hsl(var(--muted))]">
                  <VideoThumbnailImg
                    url={item.thumbnailUrl}
                    videoId={item.videoId}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
              </Link>
              <div className="min-w-0 flex-1 space-y-1">
                <Link
                  href={`/watch/${encodeURIComponent(item.videoId)}`}
                  className="line-clamp-2 font-medium hover:underline"
                >
                  {item.videoTitle ?? item.videoId}
                </Link>
                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                  <Link
                    href={`/channel/${encodeURIComponent(item.channelId)}`}
                    className="hover:underline"
                  >
                    {item.channelName ?? item.channelId}
                  </Link>
                  {" · "}Watched:{" "}
                  {formatDuration(item.durationWatched) ?? "0:00"}
                  {item.completed ? " · Completed" : ""}
                </p>
                {/* Locale and timezone differ between server and browser, so
                    the date is only formatted once hydrated. */}
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  <time
                    dateTime={new Date(item.startedAt * 1000).toISOString()}
                  >
                    {hydrated
                      ? new Date(item.startedAt * 1000).toLocaleString()
                      : "\u00a0"}
                  </time>
                </p>
              </div>
              <div className="shrink-0">
                <Button
                  variant="outline"
                  onClick={() => deleteMutation.mutate({ id: item.id })}
                  disabled={deleteMutation.isPending}
                >
                  Remove
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {hasMore ? (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            onClick={() => setPage((p) => p + 1)}
            disabled={listQuery.isFetching}
          >
            {listQuery.isFetching ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
