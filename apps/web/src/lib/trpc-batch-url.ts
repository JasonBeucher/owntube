/** A call as tRPC links see it, before the transformer serializes its input. */
export type LinkOperation = {
  type: "query" | "mutation" | "subscription";
  path: string;
  input: unknown;
};

/**
 * The GET URL the batching link builds for one query on its own, as tRPC's
 * own length check computes it: `<url>/<path>?batch=1&input=<JSON>`.
 */
export function batchedQueryUrl(
  url: string,
  path: string,
  serializedInput: unknown,
): string {
  const input = encodeURIComponent(JSON.stringify({ 0: serializedInput }));
  return `${url.replace(/\/$/, "")}/${path}?batch=1&input=${input}`;
}

/**
 * Whether a call is too long for the batching link even alone. tRPC refuses
 * such a call outright ("Input is too big for a single dispatch") instead of
 * sending it, so it has to go through an unbatched link. Only queries carry
 * their input in the URL.
 */
export function exceedsBatchedUrl(
  op: LinkOperation,
  {
    url,
    maxLength,
    serialize,
  }: {
    url: string;
    maxLength: number;
    serialize: (input: unknown) => unknown;
  },
): boolean {
  if (op.type !== "query") return false;
  return batchedQueryUrl(url, op.path, serialize(op.input)).length > maxLength;
}
