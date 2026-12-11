import { describe, expect, it } from "vitest";
import { activeSectionId } from "@/components/settings/active-section";

const sections = [
  { id: "playback", top: -400 },
  { id: "home", top: 80 },
  { id: "sources", top: 700 },
];

describe("activeSectionId", () => {
  it("picks the last section whose top passed the line", () => {
    expect(activeSectionId(sections, 120, false)).toBe("home");
    expect(activeSectionId(sections, 40, false)).toBe("playback");
  });

  it("keeps the first section current before any reaches the line", () => {
    expect(
      activeSectionId(
        sections.map((section) => ({ ...section, top: section.top + 1000 })),
        120,
        false,
      ),
    ).toBe("playback");
  });

  it("marks the last section at the bottom of the page", () => {
    expect(activeSectionId(sections, 120, true)).toBe("sources");
  });

  it("returns null without sections", () => {
    expect(activeSectionId([], 120, false)).toBeNull();
  });
});
