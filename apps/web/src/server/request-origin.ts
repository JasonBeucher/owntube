import { getAppOriginFromRequestHeaders } from "@/lib/invidious-proxy";

/** How the browser reached the app, which decides how media URLs are routed. */
export type RequestOrigin = {
  /** Public origin of this app, for the same-origin media proxies. */
  appOrigin: string;
  /** Host the browser used, so LAN upstream URLs can be rewritten to it. */
  requestHost: string;
};

export function requestOriginFromHeaders(headers: {
  get(name: string): string | null;
}): RequestOrigin {
  return {
    appOrigin: getAppOriginFromRequestHeaders(headers),
    requestHost:
      headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      headers.get("host")?.trim() ||
      "",
  };
}
