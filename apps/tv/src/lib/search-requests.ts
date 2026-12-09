const SUGGESTION_DEBOUNCE_MS = 1600;
const SUGGESTION_INTERVAL_MS = 5000;
const SUGGESTION_CACHE_MS = 5 * 60_000;
const MAX_CACHED_SUGGESTIONS = 32;
const QUOTA_RETRY_MS = 60_000;

/** Slow remote typing must not turn every intermediate word into an upstream request. */
export function createSuggestionBudget() {
  let nextRequestAt = 0;
  const cache = new Map<string, { values: string[]; expiresAt: number }>();
  return {
    read(key: string, now: number): string[] | undefined {
      const entry = cache.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now) {
        cache.delete(key);
        return undefined;
      }
      return entry.values;
    },
    delay(now: number): number {
      return Math.max(SUGGESTION_DEBOUNCE_MS, nextRequestAt - now);
    },
    started(now: number): void {
      nextRequestAt = now + SUGGESTION_INTERVAL_MS;
    },
    store(key: string, values: string[], now: number): void {
      cache.delete(key);
      cache.set(key, {
        values,
        expiresAt: now + (values.length > 0 ? SUGGESTION_CACHE_MS : 30_000),
      });
      if (cache.size > MAX_CACHED_SUGGESTIONS) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
    },
  };
}

/** Only OwnTube's temporary process limit is eligible; other upstream errors remain visible. */
export function isTemporarySearchQuota(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message === "Upstream rate limit reached for this process";
}

export function waitForSearchQuota(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Search cancelled"));
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      reject(new Error("Search cancelled"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, QUOTA_RETRY_MS);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** One recovery attempt after the default server window; never loop on a saturated server. */
export async function searchWithQuotaRecovery<T>(
  request: () => Promise<T>,
  options: {
    signal: AbortSignal;
    onWaiting: (waiting: boolean) => void;
    isVisible: () => boolean;
    wait?: (signal: AbortSignal) => Promise<void>;
  },
): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (!isTemporarySearchQuota(error) || options.signal.aborted) throw error;
    options.onWaiting(true);
    try {
      await (options.wait ?? waitForSearchQuota)(options.signal);
      if (options.signal.aborted || !options.isVisible()) throw error;
      return await request();
    } finally {
      options.onWaiting(false);
    }
  }
}
