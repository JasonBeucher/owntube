import { describe, expect, it } from "vitest";
import {
  hasTopic,
  MAX_TASTE_TOPICS,
  mergeTopics,
  splitTopics,
  toggleTopic,
  topicChoices,
} from "@/lib/taste-topics";

describe("splitTopics", () => {
  it("splits on commas, semicolons and newlines", () => {
    expect(splitTopics(" jazz guitar, retro gaming;kubernetes\n,, ")).toEqual([
      "jazz guitar",
      "retro gaming",
      "kubernetes",
    ]);
  });
});

describe("mergeTopics", () => {
  it("keeps the first spelling of case-insensitive duplicates", () => {
    expect(mergeTopics(["DIY", "Linux"], ["diy", " linux ", "Jazz"])).toEqual([
      "DIY",
      "Linux",
      "Jazz",
    ]);
  });

  it("drops blanks and shortens long topics like the server", () => {
    expect(mergeTopics(["  ", "a".repeat(90)])).toEqual(["a".repeat(80)]);
  });

  it("stops at the stored maximum", () => {
    const many = Array.from({ length: 30 }, (_, i) => `topic ${i}`);
    const merged = mergeTopics(many);
    expect(merged).toHaveLength(MAX_TASTE_TOPICS);
    expect(merged.at(-1)).toBe("topic 23");
  });
});

describe("toggleTopic", () => {
  it("adds an unselected topic", () => {
    expect(toggleTopic(["linux"], "music")).toEqual(["linux", "music"]);
  });

  it("removes a selected topic whatever its case", () => {
    expect(toggleTopic(["Linux", "music"], "linux")).toEqual(["music"]);
  });

  it("ignores additions once full", () => {
    const full = Array.from({ length: MAX_TASTE_TOPICS }, (_, i) => `t${i}`);
    expect(toggleTopic(full, "one more")).toEqual(full);
  });
});

describe("topicChoices", () => {
  it("lists suggestions first, then the user's own topics once", () => {
    expect(
      topicChoices(["linux", "music"], ["Music", "jazz guitar", "linux"]),
    ).toEqual(["linux", "music", "jazz guitar"]);
  });
});

describe("hasTopic", () => {
  it("compares trimmed and case-insensitive", () => {
    expect(hasTopic(["Jazz Guitar"], " jazz guitar ")).toBe(true);
    expect(hasTopic(["jazz"], "jazz guitar")).toBe(false);
  });
});
