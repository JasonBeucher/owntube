import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  bodyFromParts,
  googlevideoUrlFromVideoplaybackQuery,
  parseByteRange,
  redirectorUrlOf,
} from "@/server/services/googlevideo-stream";

describe("googlevideoUrlFromVideoplaybackQuery", () => {
  it("rebuilds the signed URL on the host named by the query", () => {
    const url = googlevideoUrlFromVideoplaybackQuery(
      new URLSearchParams(
        "expire=1&itag=137&host=rr2---sn-ajab55-5c.googlevideo.com&sig=abc",
      ),
    );
    expect(url?.toString()).toBe(
      "https://rr2---sn-ajab55-5c.googlevideo.com/videoplayback?expire=1&itag=137&sig=abc",
    );
  });

  it("leaves the caller's query untouched", () => {
    const query = new URLSearchParams(
      "itag=137&host=rr1---sn-a.googlevideo.com",
    );
    googlevideoUrlFromVideoplaybackQuery(query);
    expect(query.get("host")).toBe("rr1---sn-a.googlevideo.com");
  });

  it("refuses a query without a googlevideo host", () => {
    for (const query of [
      "itag=137",
      "itag=137&host=example.org",
      "itag=137&host=googlevideo.com.example.org",
      "itag=137&host=rr1---sn-a.googlevideo.com.example.org",
      "itag=137&host=rr1---sn-a.googlevideo.com%2F@example.org",
      "itag=137&host=rr1---sn-a.googlevideo.com:8080",
      "itag=137&host=192.168.1.11",
    ]) {
      expect(
        googlevideoUrlFromVideoplaybackQuery(new URLSearchParams(query)),
      ).toBeNull();
    }
  });
});

describe("redirectorUrlOf", () => {
  it("asks Google's redirector for the same signed file", () => {
    const file = new URL(
      "https://rr6---sn-ajab55-5c.googlevideo.com/videoplayback?expire=1&itag=137&mn=sn-ajab55-5c&sig=abc",
    );
    expect(redirectorUrlOf(file).toString()).toBe(
      "https://redirector.googlevideo.com/videoplayback?expire=1&itag=137&mn=sn-ajab55-5c&sig=abc",
    );
    expect(file.hostname).toBe("rr6---sn-ajab55-5c.googlevideo.com");
  });
});

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  const chunks: Buffer[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString("utf8");
}

const noMore = async () => null;

describe("bodyFromParts", () => {
  it("passes a single part through to its end", async () => {
    const upstream = new PassThrough();
    const body = bodyFromParts({ upstream, bytes: 10 }, noMore);
    upstream.write("hello");
    upstream.end("world");
    expect(await readAll(body)).toBe("helloworld");
  });

  it("joins the parts in order and asks for each only when needed", async () => {
    const parts = ["one-", "two-", "three"].map((text) => {
      const upstream = new PassThrough();
      upstream.end(text);
      return { upstream, bytes: text.length };
    });
    let asked = 0;
    const body = bodyFromParts(parts[0], async () => {
      asked += 1;
      return parts[asked] ?? null;
    });
    expect(asked).toBe(0);
    expect(await readAll(body)).toBe("one-two-three");
    expect(asked).toBe(3);
  });

  it("reads a short remainder to the end when the reader leaves", async () => {
    const upstream = new PassThrough();
    const body = bodyFromParts({ upstream, bytes: 1_000 }, noMore);
    const reader = body.getReader();
    upstream.write(Buffer.alloc(400));
    await reader.read();
    await reader.cancel();
    expect(upstream.destroyed).toBe(false);

    const ended = new Promise((resolve) => upstream.once("end", resolve));
    upstream.end(Buffer.alloc(600));
    await ended;
    expect(upstream.readableEnded).toBe(true);
  });

  it("asks for nothing more once the reader has left", async () => {
    const upstream = new PassThrough();
    let asked = 0;
    const body = bodyFromParts({ upstream, bytes: 1_000 }, async () => {
      asked += 1;
      return null;
    });
    const reader = body.getReader();
    upstream.write(Buffer.alloc(400));
    await reader.read();
    await reader.cancel();
    const ended = new Promise((resolve) => upstream.once("end", resolve));
    upstream.end(Buffer.alloc(600));
    await ended;
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(asked).toBe(0);
  });

  it("frees a part that arrives after the reader has left", async () => {
    const first = new PassThrough();
    const late = new PassThrough();
    let deliver: (part: { upstream: PassThrough; bytes: number }) => void =
      () => {};
    const body = bodyFromParts(
      { upstream: first, bytes: 3 },
      () =>
        new Promise((resolve) => {
          deliver = resolve;
        }),
    );
    const reader = body.getReader();
    first.end("abc");
    await reader.read();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await reader.cancel();
    deliver({ upstream: late, bytes: 50_000_000 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(late.destroyed).toBe(true);
  });

  it("closes the connection when much is left", async () => {
    const upstream = new PassThrough();
    const body = bodyFromParts({ upstream, bytes: 50_000_000 }, noMore);
    const reader = body.getReader();
    upstream.write(Buffer.alloc(400));
    await reader.read();
    await reader.cancel();
    expect(upstream.destroyed).toBe(true);
  });

  it("closes the connection when the length is unknown", async () => {
    const upstream = new PassThrough();
    const body = bodyFromParts({ upstream, bytes: null }, noMore);
    await body.cancel();
    expect(upstream.destroyed).toBe(true);
  });

  it("fails the read when the connection drops mid-body", async () => {
    const upstream = new PassThrough();
    const body = bodyFromParts({ upstream, bytes: 1_000 }, noMore);
    const reader = body.getReader();
    upstream.write(Buffer.alloc(400));
    await reader.read();
    upstream.destroy(new Error("reset"));
    await expect(reader.read()).rejects.toThrow();
  });

  it("fails the read when the next part cannot be had", async () => {
    const upstream = new PassThrough();
    const body = bodyFromParts({ upstream, bytes: 3 }, async () => {
      throw new Error("refused");
    });
    upstream.end("abc");
    await expect(readAll(body)).rejects.toThrow("refused");
  });

  it("stops reading ahead once its buffer is full", async () => {
    const upstream = new PassThrough({ highWaterMark: 64 * 1024 });
    bodyFromParts({ upstream, bytes: 50_000_000 }, noMore);
    for (let written = 0; written < 40; written += 1) {
      upstream.write(Buffer.alloc(64 * 1024));
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(upstream.isPaused()).toBe(true);
    upstream.destroy();
  });
});

describe("parseByteRange", () => {
  it("reads a closed and an open range", () => {
    expect(parseByteRange("bytes=0-1")).toEqual({ start: 0, end: 1 });
    expect(parseByteRange(" bytes=3080192- ")).toEqual({
      start: 3080192,
      end: null,
    });
  });

  it("refuses what is not one plain range", () => {
    for (const range of [
      "bytes=-500",
      "bytes=0-1,5-9",
      "bytes=9-3",
      "items=0-1",
      "bytes=a-b",
      "",
    ]) {
      expect(parseByteRange(range)).toBeNull();
    }
  });
});
