import { describe, expect, it } from "vitest";
import {
  describeThemeBuild,
  describeThemeChannels,
} from "@/components/themes/theme-labels";

describe("describeThemeBuild", () => {
  it("says nothing when idle", () => {
    expect(
      describeThemeBuild({ state: "idle", phase: null, done: 0, total: 0 }),
    ).toBeNull();
  });

  it("shows the phase and its progress", () => {
    expect(
      describeThemeBuild({
        state: "running",
        phase: "classify",
        done: 40,
        total: 268,
      }),
    ).toBe("Sorting your channels: 40 of 268");
    expect(
      describeThemeBuild({
        state: "running",
        phase: "taxonomy",
        done: 0,
        total: 1,
      }),
    ).toBe("Finding your themes…");
  });

  it("explains a pause after an outage", () => {
    expect(
      describeThemeBuild({ state: "paused", phase: null, done: 0, total: 0 }),
    ).toContain("didn't answer");
  });
});

describe("describeThemeChannels", () => {
  it("counts main and second-theme channels", () => {
    expect(describeThemeChannels(1, 0)).toBe("1 channel");
    expect(describeThemeChannels(12, 3)).toBe("12 channels · 3 more in part");
  });
});
