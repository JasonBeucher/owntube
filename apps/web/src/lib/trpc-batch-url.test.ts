import superjson from "superjson";
import { describe, expect, it } from "vitest";
import {
  batchedQueryUrl,
  exceedsBatchedUrl,
  type LinkOperation,
} from "@/lib/trpc-batch-url";

const options = {
  url: "/api/trpc",
  maxLength: 2083,
  serialize: (input: unknown) => superjson.serialize(input),
};

function query(input: unknown): LinkOperation {
  return { type: "query", path: "channel.page", input };
}

describe("batchedQueryUrl", () => {
  it("builds the URL the batching link checks", () => {
    expect(batchedQueryUrl("/api/trpc", "video.get", { json: { id: 1 } })).toBe(
      `/api/trpc/video.get?batch=1&input=${encodeURIComponent('{"0":{"json":{"id":1}}}')}`,
    );
  });

  it("ignores a trailing slash on the base URL", () => {
    expect(batchedQueryUrl("/api/trpc/", "a.b", null)).toBe(
      batchedQueryUrl("/api/trpc", "a.b", null),
    );
  });
});

describe("exceedsBatchedUrl", () => {
  it("keeps ordinary queries batched", () => {
    expect(exceedsBatchedUrl(query({ channelId: "UC123" }), options)).toBe(
      false,
    );
  });

  it("sends a query with a long channel continuation on its own", () => {
    const continuation = "4qmFsgLzGRIYVUNz".repeat(280);
    expect(
      exceedsBatchedUrl(
        query({ channelId: "UC123", tab: "videos", cursor: continuation }),
        options,
      ),
    ).toBe(true);
  });

  it("splits exactly at the limit", () => {
    const op = query({ channelId: "UC123" });
    const length = batchedQueryUrl(
      options.url,
      op.path,
      options.serialize(op.input),
    ).length;
    expect(exceedsBatchedUrl(op, { ...options, maxLength: length })).toBe(
      false,
    );
    expect(exceedsBatchedUrl(op, { ...options, maxLength: length - 1 })).toBe(
      true,
    );
  });

  it("never reroutes mutations, whose input travels in the body", () => {
    const long = "x".repeat(10_000);
    expect(
      exceedsBatchedUrl(
        { type: "mutation", path: "playlists.create", input: { name: long } },
        options,
      ),
    ).toBe(false);
  });
});
