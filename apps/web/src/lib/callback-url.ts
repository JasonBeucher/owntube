/**
 * Same-origin path to land on after signing in, read from `?callbackUrl=`.
 * Anything a browser could resolve to another host falls back to Home:
 * `//host` and `/\host` are protocol-relative, and browsers drop tabs and
 * newlines from URLs, so `/<tab>/host` becomes `//host` too.
 */
export function safeCallbackPath(value: string | string[] | undefined): string {
  const raw = typeof value === "string" ? value : (value?.[0] ?? "");
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code < 0x20 || code === 0x7f || raw[i] === "\\") return "/";
  }
  return raw;
}
