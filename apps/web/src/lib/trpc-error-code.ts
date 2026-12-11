/**
 * tRPC error code ("CONFLICT", "UNAUTHORIZED", …) of a failed call, absent
 * when the request never got an answer from the server.
 */
export function trpcErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("data" in error)) {
    return undefined;
  }
  const { data } = error as { data?: unknown };
  if (typeof data !== "object" || data === null || !("code" in data)) {
    return undefined;
  }
  const { code } = data as { code?: unknown };
  return typeof code === "string" ? code : undefined;
}
