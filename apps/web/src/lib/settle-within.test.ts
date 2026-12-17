import { afterEach, describe, expect, it, vi } from "vitest";
import { settleWithin } from "@/lib/settle-within";

describe("settleWithin", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the value of a promise that settles in time", async () => {
    expect(await settleWithin(Promise.resolve("done"), 50)).toBe("done");
  });

  it("returns null once the budget has passed", async () => {
    vi.useFakeTimers();
    const pending = settleWithin(new Promise<string>(() => {}), 500);
    await vi.advanceTimersByTimeAsync(500);
    expect(await pending).toBeNull();
  });

  it("lets a failure through when it happens in time", async () => {
    await expect(
      settleWithin(Promise.reject(new Error("upstream down")), 50),
    ).rejects.toThrow("upstream down");
  });
});
