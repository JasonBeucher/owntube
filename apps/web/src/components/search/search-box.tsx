"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { IconClock, IconClose, IconSearch } from "@/components/ui/icons";
import {
  filterSearchQueryHistory,
  readSearchQueryHistory,
  recordSearchQuery,
} from "@/lib/search-query-history";
import { mergeSearchSuggestions } from "@/lib/search-suggestions-list";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

const HISTORY_SUGGESTIONS = 4;
const MAX_SUGGESTIONS = 8;

/**
 * Search field with a suggestion list (ARIA combobox): recent searches kept in
 * this browser first, then the upstream autocomplete.
 */
export function SearchBox({
  initialQuery = "",
  autoFocus = false,
  shortcut = false,
  className,
}: {
  initialQuery?: string;
  autoFocus?: boolean;
  shortcut?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // On the results page the field holds the query being shown.
  const presetQuery =
    pathname === "/search"
      ? (searchParams.get("q")?.trim() ?? initialQuery)
      : initialQuery;
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(presetQuery);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [history, setHistory] = useState<string[]>([]);
  const deferredQuery = useDeferredValue(query.trim());

  useEffect(() => {
    setHistory(readSearchQueryHistory());
  }, []);

  useEffect(() => {
    setQuery(presetQuery);
  }, [presetQuery]);

  useEffect(() => {
    if (!shortcut) return;
    function focusSearch(event: globalThis.KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input,textarea,select,dialog"))
      )
        return;
      const field = inputRef.current;
      if (!field?.offsetWidth) return;
      event.preventDefault();
      field.focus();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [shortcut]);

  const upstream = trpc.search.suggestions.useQuery(
    { q: deferredQuery },
    {
      enabled: open && deferredQuery.length >= 2,
      staleTime: 5 * 60_000,
      placeholderData: (previous) => previous,
    },
  );

  const historyMatches = useMemo(
    () => filterSearchQueryHistory(history, query, HISTORY_SUGGESTIONS),
    [history, query],
  );

  const suggestions = useMemo(() => {
    const merged = mergeSearchSuggestions(
      query,
      historyMatches,
      deferredQuery.length >= 2 ? (upstream.data?.suggestions ?? []) : [],
      MAX_SUGGESTIONS,
    );
    const fromHistory = new Set(historyMatches.map((q) => q.toLowerCase()));
    return merged.map((text) => ({
      text,
      fromHistory: fromHistory.has(text.toLowerCase()),
    }));
  }, [query, deferredQuery, historyMatches, upstream.data]);

  const showList = open && suggestions.length > 0;

  function submit(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setHistory(recordSearchQuery(trimmed));
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const active = activeIndex >= 0 ? suggestions[activeIndex] : undefined;
    submit(active ? active.text : query);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) =>
        suggestions.length === 0 ? -1 : (index + 1) % suggestions.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        suggestions.length === 0
          ? -1
          : (index - 1 + suggestions.length) % suggestions.length,
      );
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
        setActiveIndex(-1);
      }
    }
  }

  return (
    <search className={cn("relative block", className)}>
      <form action="/search" onSubmit={onSubmit}>
        <div className="flex h-11 items-center gap-2.5 rounded-full border border-transparent bg-raised px-4 focus-within:border-outline">
          <IconSearch size={18} className="shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="search"
            name="q"
            value={query}
            // biome-ignore lint/a11y/noAutofocus: the dedicated search page opens with the field ready
            autoFocus={autoFocus}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Search videos and channels"
            aria-label={shortcut ? "Global search" : "Search"}
            aria-keyshortcuts={shortcut ? "/" : undefined}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showList}
            aria-controls={listboxId}
            aria-activedescendant={
              showList && activeIndex >= 0
                ? `${listboxId}-${activeIndex}`
                : undefined
            }
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-md text-fg placeholder:text-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {shortcut && !query ? (
            <kbd className="grid size-6 place-items-center rounded-md border border-line bg-surface font-sans text-sm text-muted">
              /
            </kbd>
          ) : null}
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery("");
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
              className="-mr-2 grid size-9 place-items-center rounded-full text-muted hover:text-fg"
            >
              <IconClose size={16} />
            </button>
          ) : null}
        </div>
        <div
          id={listboxId}
          role="listbox"
          aria-label="Suggestions"
          hidden={!showList}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-panel border border-line bg-surface py-1.5 shadow-float"
        >
          {suggestions.map((suggestion, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: options are driven from the field with aria-activedescendant, which handles the keys
            <div
              key={suggestion.text}
              id={`${listboxId}-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === activeIndex}
              // Keep focus in the field so the list stays open until the choice lands.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => submit(suggestion.text)}
              className="flex min-h-11 cursor-pointer items-center gap-3 px-4 text-md aria-selected:bg-raised hover:bg-raised"
            >
              {suggestion.fromHistory ? (
                <IconClock size={18} className="shrink-0 text-muted" />
              ) : (
                <IconSearch size={18} className="shrink-0 text-muted" />
              )}
              <span className="truncate">{suggestion.text}</span>
            </div>
          ))}
        </div>
      </form>
    </search>
  );
}
