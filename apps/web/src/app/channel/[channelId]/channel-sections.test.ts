import { describe, expect, it } from "vitest";
import {
  CHANNEL_SECTIONS,
  channelSectionHref,
  parseChannelSection,
} from "@/app/channel/[channelId]/channel-sections";

describe("parseChannelSection", () => {
  it("reads each known section", () => {
    for (const section of CHANNEL_SECTIONS) {
      expect(parseChannelSection(section.value)).toBe(section.value);
    }
  });

  it("falls back to the videos for a missing or unknown tab", () => {
    expect(parseChannelSection(null)).toBe("videos");
    expect(parseChannelSection(undefined)).toBe("videos");
    expect(parseChannelSection("")).toBe("videos");
    expect(parseChannelSection("series")).toBe("videos");
    expect(parseChannelSection("Shorts")).toBe("videos");
  });
});

describe("channelSectionHref", () => {
  const path = "/channel/UC123";

  it("sets the tab parameter for a section other than videos", () => {
    expect(channelSectionHref(path, "", "shorts")).toBe(`${path}?tab=shorts`);
    expect(channelSectionHref(path, "tab=shorts", "about")).toBe(
      `${path}?tab=about`,
    );
  });

  it("drops the tab parameter for the videos", () => {
    expect(channelSectionHref(path, "tab=about", "videos")).toBe(path);
    expect(channelSectionHref(path, "", "videos")).toBe(path);
  });

  it("keeps the other parameters", () => {
    expect(channelSectionHref(path, "ref=home&tab=about", "videos")).toBe(
      `${path}?ref=home`,
    );
    expect(channelSectionHref(path, "ref=home", "shorts")).toBe(
      `${path}?ref=home&tab=shorts`,
    );
  });
});
