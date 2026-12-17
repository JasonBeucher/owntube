import { vi } from "vitest";

/** Proxy tests stub `fetch`; route tests use the same stub via this bridge. */
vi.mock("@/server/services/upstream-get", () => ({
  upstreamGetText: async (url: string) => {
    const res = await globalThis.fetch(url);
    return {
      status: res.status,
      ok: res.ok,
      text: await res.text(),
    };
  },
}));

/**
 * Keep proxy/router tests focused on their own mocked upstream calls; tests
 * covering original-title resolution unmock this module explicitly.
 */
vi.mock("@/server/services/original-titles", () => ({
  applyOriginalTitles: async <T extends { videoId: string; title: string }>(
    _db: unknown,
    videos: readonly T[],
  ): Promise<T[]> => [...videos],
  resolveOriginalTitle: async (
    _db: unknown,
    _videoId: string,
    fallbackTitle: string,
  ): Promise<string> => fallbackTitle,
  rememberOriginalTitles: () => {},
  resetOriginalTitleCacheForTests: () => {},
}));
