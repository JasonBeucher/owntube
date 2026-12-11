import { describe, expect, it } from "vitest";
import { safeCallbackPath } from "@/lib/callback-url";

describe("safeCallbackPath", () => {
  it("keeps same-origin paths with their query", () => {
    expect(safeCallbackPath("/watch/abc123?t=42")).toBe("/watch/abc123?t=42");
    expect(safeCallbackPath("/search?q=woodworking")).toBe(
      "/search?q=woodworking",
    );
  });

  it("reads the first value of a repeated parameter", () => {
    expect(safeCallbackPath(["/settings", "/library"])).toBe("/settings");
  });

  it("falls back to Home when missing or empty", () => {
    expect(safeCallbackPath(undefined)).toBe("/");
    expect(safeCallbackPath("")).toBe("/");
    expect(safeCallbackPath([])).toBe("/");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeCallbackPath("https://evil.example/")).toBe("/");
    expect(safeCallbackPath("//evil.example/")).toBe("/");
    expect(safeCallbackPath("javascript:alert(1)")).toBe("/");
  });

  it("rejects paths a browser would turn into another host", () => {
    expect(safeCallbackPath("/\\evil.example")).toBe("/");
    expect(safeCallbackPath("/\t/evil.example")).toBe("/");
    expect(safeCallbackPath("/\n/evil.example")).toBe("/");
  });
});
