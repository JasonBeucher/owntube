import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { errorMessage } from "@/lib/api";
import { createVisibleCommit } from "@/lib/visible-commit";
import { LayerContext } from "@/navigation";

/**
 * Data hooks over the vanilla tRPC client. Screens stay mounted (see Shell), so
 * instead of refetching on every visit they subscribe to tags that mutations
 * invalidate: liking a video bumps "library", finishing a video bumps
 * "history", and every screen showing those refreshes in the background.
 */
export type Tag =
  | "history"
  | "library"
  | "playlists"
  | "subscriptions"
  | "shares"
  | "settings";

const versions = new Map<Tag, number>();
const listeners = new Set<() => void>();

export function invalidate(...tags: Tag[]): void {
  for (const tag of tags) versions.set(tag, (versions.get(tag) ?? 0) + 1);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Changes when one of `tags` is invalidated, once the screen is visible. */
export function useTagsVersion(tags: readonly Tag[]): string {
  const layer = useContext(LayerContext);
  const version = useSyncExternalStore(subscribe, () =>
    tags.map((tag) => versions.get(tag) ?? 0).join("."),
  );
  const visibleVersion = useRef(version);
  // Hidden tabs keep their rows and refresh once when they become visible.
  if (!layer || layer.onTop) visibleVersion.current = version;
  return visibleVersion.current;
}

/** Hidden screens retain results without rebuilding their lists behind the player/search. */
function useVisibleCommit() {
  const layer = useContext(LayerContext);
  const visible = !layer || layer.onTop;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const [deferred] = useState(createVisibleCommit);
  useEffect(() => {
    if (visible) deferred.flush();
  }, [visible, deferred]);
  return useCallback(
    (commit: () => void) => deferred.run(commit, visibleRef.current),
    [deferred],
  );
}

export type QueryState<T> = {
  data: T | undefined;
  error: string | null;
  /** True only until the first result; background refreshes keep old data. */
  loading: boolean;
  refetch: () => void;
};

export function useQuery<T>(
  queryFn: () => Promise<T>,
  deps: readonly unknown[],
  tags: readonly Tag[] = [],
  options: { enabled?: boolean } = {},
): QueryState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const tagsVersion = useTagsVersion(tags);
  const depsKeyRef = useRef<readonly unknown[] | null>(null);
  const enabled = options.enabled !== false;
  const commit = useVisibleCommit();

  // queryFn identity is owned by the caller through deps.
  // biome-ignore lint/correctness/useExhaustiveDependencies: deps are explicit
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const depsChanged =
      depsKeyRef.current === null ||
      depsKeyRef.current.length !== deps.length ||
      depsKeyRef.current.some((value, index) => value !== deps[index]);
    depsKeyRef.current = deps;
    if (depsChanged) {
      setData(undefined);
      setLoading(true);
    }
    setError(null);
    queryFn().then(
      (result) => {
        if (cancelled) return;
        commit(() => {
          if (cancelled) return;
          setData(result);
          setLoading(false);
        });
      },
      (err: unknown) => {
        if (cancelled) return;
        commit(() => {
          if (cancelled) return;
          setError(errorMessage(err));
          setLoading(false);
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [...deps, tagsVersion, reload, enabled]);

  const refetch = useCallback(() => setReload((value) => value + 1), []);
  return { data, error, loading, refetch };
}

export type Page<T, C> = { items: T[]; next: C | undefined };

export type PagedState<T> = {
  items: T[];
  error: string | null;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
};

/**
 * Cursor pagination (page numbers or continuation tokens). Pages are deduped by
 * `keyOf` because upstream pages overlap.
 */
export function usePaged<T, C>(
  fetchPage: (
    cursor: C | undefined,
    signal: AbortSignal,
  ) => Promise<Page<T, C>>,
  keyOf: (item: T) => string,
  deps: readonly unknown[],
  tags: readonly Tag[] = [],
): PagedState<T> {
  const [items, setItems] = useState<T[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [reload, setReload] = useState(0);
  const tagsVersion = useTagsVersion(tags);
  const commit = useVisibleCommit();

  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const keyRef = useRef(keyOf);
  keyRef.current = keyOf;
  const cursorRef = useRef<C | undefined>(undefined);
  const generationRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const pageAbortRef = useRef<AbortController | null>(null);
  const refreshingRef = useRef(true);
  const layer = useContext(LayerContext);
  const visibleRef = useRef(true);
  visibleRef.current = !layer || layer.onTop;
  const depsKeyRef = useRef<readonly unknown[] | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: deps are explicit
  useEffect(() => {
    const generation = ++generationRef.current;
    const controller = new AbortController();
    refreshingRef.current = true;
    cursorRef.current = undefined;
    const depsChanged =
      depsKeyRef.current === null ||
      depsKeyRef.current.length !== deps.length ||
      depsKeyRef.current.some((value, index) => value !== deps[index]);
    depsKeyRef.current = deps;
    if (depsChanged) {
      setItems([]);
      setLoading(true);
    }
    setError(null);
    loadingMoreRef.current = false;
    setLoadingMore(false);
    fetchRef.current(undefined, controller.signal).then(
      (page) => {
        if (generation !== generationRef.current) return;
        commit(() => {
          if (generation !== generationRef.current) return;
          cursorRef.current = page.next;
          refreshingRef.current = false;
          setItems(dedupe(page.items, keyRef.current));
          setHasMore(page.next !== undefined);
          setLoading(false);
        });
      },
      (err: unknown) => {
        if (generation !== generationRef.current) return;
        commit(() => {
          if (generation !== generationRef.current) return;
          setError(errorMessage(err));
          refreshingRef.current = false;
          setLoading(false);
        });
      },
    );
    return () => {
      generationRef.current++;
      controller.abort();
      pageAbortRef.current?.abort();
    };
  }, [...deps, tagsVersion, reload]);

  const loadMore = useCallback(() => {
    if (
      !visibleRef.current ||
      refreshingRef.current ||
      loadingMoreRef.current ||
      cursorRef.current === undefined
    )
      return;
    const generation = generationRef.current;
    const controller = new AbortController();
    pageAbortRef.current = controller;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    fetchRef.current(cursorRef.current, controller.signal).then(
      (page) => {
        if (generation !== generationRef.current) return;
        commit(() => {
          if (generation !== generationRef.current) return;
          cursorRef.current = page.next;
          setItems((previous) =>
            dedupe([...previous, ...page.items], keyRef.current),
          );
          setHasMore(page.next !== undefined);
          loadingMoreRef.current = false;
          setLoadingMore(false);
        });
      },
      () => {
        if (generation !== generationRef.current) return;
        commit(() => {
          if (generation !== generationRef.current) return;
          loadingMoreRef.current = false;
          setLoadingMore(false);
        });
      },
    );
  }, [commit]);

  const refetch = useCallback(() => setReload((value) => value + 1), []);
  return { items, error, loading, loadingMore, hasMore, loadMore, refetch };
}

function dedupe<T>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
