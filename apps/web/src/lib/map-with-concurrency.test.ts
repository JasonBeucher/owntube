import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";

describe("mapWithConcurrency", () => {
  it("keeps the order and never exceeds the limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const results = await mapWithConcurrency(
      [30, 10, 20, 5, 15],
      2,
      async (delay, index) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, delay));
        inFlight--;
        return `${index}:${delay}`;
      },
    );
    expect(results).toEqual(["0:30", "1:10", "2:20", "3:5", "4:15"]);
    expect(peak).toBe(2);
  });

  it("handles an empty list", async () => {
    expect(await mapWithConcurrency([], 4, async (value) => value)).toEqual([]);
  });
});
