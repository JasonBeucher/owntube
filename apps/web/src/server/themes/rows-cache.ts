/**
 * Home theme rows computed per user, kept a few minutes so that coming back
 * to the home page does not fetch every channel feed again. Any change to the
 * user's themes or classifications clears it.
 */

const ROWS_CACHE_TTL_MS = 10 * 60_000;

const cache = new Map<string, { expiresAt: number; value: unknown }>();

function key(userId: number, name: string): string {
  return `${userId}:${name}`;
}

export function readThemeRowsCache<T>(userId: number, name: string): T | null {
  const hit = cache.get(key(userId, name));
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(key(userId, name));
    return null;
  }
  return hit.value as T;
}

export function writeThemeRowsCache(
  userId: number,
  name: string,
  value: unknown,
): void {
  cache.set(key(userId, name), {
    expiresAt: Date.now() + ROWS_CACHE_TTL_MS,
    value,
  });
}

export function clearThemeRowsCache(userId: number): void {
  const prefix = `${userId}:`;
  for (const cacheKey of cache.keys()) {
    if (cacheKey.startsWith(prefix)) cache.delete(cacheKey);
  }
}
