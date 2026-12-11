import { describe, expect, it } from "vitest";
import { commentCountLabel } from "@/app/watch/[videoId]/comment-count";

describe("commentCountLabel", () => {
  it("prefers the upstream total", () => {
    expect(commentCountLabel({ total: 2481, loaded: 20, hasMore: true })).toBe(
      "2.5K",
    );
    expect(commentCountLabel({ total: 7, loaded: 7, hasMore: false })).toBe(
      "7",
    );
  });

  it("counts the loaded comments without a total", () => {
    expect(
      commentCountLabel({ total: undefined, loaded: 20, hasMore: true }),
    ).toBe("20+");
    expect(commentCountLabel({ total: 0, loaded: 3, hasMore: false })).toBe(
      "3",
    );
  });

  it("shows nothing before any comment loads", () => {
    expect(
      commentCountLabel({ total: undefined, loaded: 0, hasMore: false }),
    ).toBeNull();
  });
});
