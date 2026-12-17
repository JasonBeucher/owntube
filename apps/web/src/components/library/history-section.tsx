"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useState } from "react";
import {
  formatHistoryTime,
  groupHistoryByDay,
  historyRowProgress,
} from "@/components/library/history-days";
import { linkableChannelId } from "@/components/library/library-format";
import { LibraryItemMenu } from "@/components/library/library-item-menu";
import {
  LibraryEmpty,
  LibraryError,
} from "@/components/library/library-states";
import {
  channelPart,
  LibraryRowsSkeleton,
  LibraryVideoRow,
} from "@/components/library/library-video-row";
import {
  TakeoutImportCard,
  TakeoutImportSheet,
} from "@/components/library/takeout-import";
import {
  type HistoryItem,
  useRemoveHistoryEntry,
} from "@/components/library/use-library-data";
import { Button } from "@/components/ui/button";
import { IconClock, IconSearch } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

const HISTORY_PAGE_SIZE = 50;
/** Typing settles this long before the search runs. */
const SEARCH_DELAY_MS = 250;

/**
 * The history, one page of the API after another as "Show more" asks for
 * them. A new search starts over at the first page and keeps the previous
 * results on screen until its own arrive.
 */
function useHistoryPages(search: string) {
  const [pageCount, setPageCount] = useState(1);
  const [pagesFor, setPagesFor] = useState(search);
  if (pagesFor !== search) {
    setPagesFor(search);
    setPageCount(1);
  }
  const q = search || undefined;
  const first = trpc.history.list.useQuery(
    { page: 1, pageSize: HISTORY_PAGE_SIZE, q },
    { staleTime: 0, placeholderData: keepPreviousData },
  );
  const more = trpc.useQueries((t) =>
    Array.from({ length: pageCount - 1 }, (_, index) =>
      t.history.list(
        { page: index + 2, pageSize: HISTORY_PAGE_SIZE, q },
        { staleTime: 0 },
      ),
    ),
  );

  // Pages are offsets, so a row can shift onto the next page between
  // fetches; it is listed once.
  const seen = new Set<number>();
  const rows: HistoryItem[] = [];
  for (const page of [first.data, ...more.map((query) => query.data)]) {
    for (const row of page ?? []) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      rows.push(row);
    }
  }

  const lastPage = more.length > 0 ? more[more.length - 1]?.data : first.data;
  const failedPage = more.find((query) => query.isError);
  return {
    first,
    rows,
    searching: first.isPlaceholderData,
    hasMore:
      !first.isPlaceholderData && (lastPage?.length ?? 0) >= HISTORY_PAGE_SIZE,
    loadingMore: more.some((query) => query.isPending),
    failedPage,
    loadMore: () => setPageCount((pages) => pages + 1),
  };
}

function HistoryRow({
  item,
  onRemove,
}: {
  item: HistoryItem;
  onRemove: () => void;
}) {
  const time = formatHistoryTime(new Date(item.startedAt * 1000));
  // When upstream knows nothing of a video, the API repeats its ids as its
  // title and channel name.
  const title = item.videoTitle === item.videoId ? null : item.videoTitle;
  const channelName =
    item.channelName === item.channelId ? undefined : item.channelName;
  const channel = channelPart(item.channelId, item.channelName);
  return (
    <LibraryVideoRow
      videoId={item.videoId}
      title={title}
      thumbnailUrl={item.thumbnailUrl}
      progress={historyRowProgress(item)}
      leading={
        <span className="hidden w-12 shrink-0 text-sm text-muted tabular-nums sm:block">
          {time}
        </span>
      }
      meta={
        <>
          {/* From sm up the time leads the row, so only the channel stays. */}
          <span className="tabular-nums sm:hidden">
            {time}
            {channel ? " · " : null}
          </span>
          {channel}
        </>
      }
      actions={
        <LibraryItemMenu
          offerMarkWatched={item.completed !== 1}
          video={{
            videoId: item.videoId,
            title: title ?? undefined,
            channelId: linkableChannelId(item.channelId) ?? undefined,
            channelName,
            durationSeconds: item.videoDurationSeconds || undefined,
          }}
          removeLabel="Remove from history"
          onRemove={onRemove}
        />
      }
    />
  );
}

function HistorySkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <Skeleton className="mt-1.5 h-4 w-24 rounded-badge" />
      <LibraryRowsSkeleton count={5} />
    </div>
  );
}

/**
 * What was watched, grouped by day, with a search over titles and channels.
 * On wide screens the Takeout import sits beside it; on smaller ones it
 * opens from a button.
 */
export function HistorySection() {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const removeEntry = useRemoveHistoryEntry();

  useEffect(() => {
    const timer = window.setTimeout(
      () => setSearch(query.trim()),
      SEARCH_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  const history = useHistoryPages(search);
  const { first, rows } = history;
  const days = groupHistoryByDay(rows, new Date());

  const importButton = (
    <Button size="sm" onClick={() => setImportOpen(true)}>
      Import from YouTube
    </Button>
  );

  let content: ReactNode;
  if (first.isPending) {
    content = <HistorySkeleton />;
  } else if (first.isError && !first.data) {
    content = (
      <LibraryError
        message="Your history couldn't load."
        retrying={first.isFetching}
        onRetry={() => void first.refetch()}
      />
    );
  } else if (rows.length === 0) {
    content = search ? (
      <output className="block py-6 text-md text-muted">
        Nothing in your history matches “{search}”.
      </output>
    ) : (
      <LibraryEmpty icon={<IconClock />} title="No history yet">
        Videos you watch show up here, grouped by day.
      </LibraryEmpty>
    );
  } else {
    content = (
      <div
        aria-busy={history.searching}
        className={cn(
          "flex flex-col gap-5 transition-opacity",
          history.searching && "opacity-60",
        )}
      >
        {days.map((day) => (
          <section
            key={day.key}
            aria-labelledby={`history-day-${day.key}`}
            className="flex flex-col gap-2"
          >
            <h3
              id={`history-day-${day.key}`}
              className="text-sm font-bold tracking-[0.08em] text-muted uppercase"
            >
              {day.label}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {day.rows.map((item) => (
                <HistoryRow
                  key={item.id}
                  item={item}
                  onRemove={() => void removeEntry(item)}
                />
              ))}
            </ul>
          </section>
        ))}
        {history.failedPage ? (
          <LibraryError
            message="More history couldn't load."
            retrying={history.failedPage.isFetching}
            onRetry={() => void history.failedPage?.refetch()}
          />
        ) : history.hasMore || history.loadingMore ? (
          <div className="flex justify-center">
            <Button
              variant="secondary"
              onClick={history.loadMore}
              disabled={history.loadingMore}
            >
              {history.loadingMore ? "Loading…" : "Show more"}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="gutter flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-10">
      <section
        aria-labelledby="history-title"
        className="flex min-w-0 flex-1 flex-col gap-3.5"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h2 id="history-title" className="font-display text-h2 font-bold">
            History
          </h2>
          <div className="relative order-last w-full sm:order-none sm:w-auto sm:flex-[0_1_340px]">
            <label htmlFor={searchId} className="sr-only">
              Search your history
            </label>
            <IconSearch
              size={18}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your history"
              maxLength={128}
              className="h-10 rounded-full pl-10"
            />
          </div>
          <div className="ml-auto lg:hidden">{importButton}</div>
        </div>
        {content}
      </section>
      <aside className="hidden w-[340px] shrink-0 lg:sticky lg:top-24 lg:block xl:w-[380px]">
        <TakeoutImportCard />
      </aside>
      {importOpen ? (
        <TakeoutImportSheet onClose={() => setImportOpen(false)} />
      ) : null}
    </div>
  );
}
