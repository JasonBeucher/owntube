import { describe, expect, it } from "vitest";
import { parseVideoLink } from "@/components/library/video-link";

describe("parseVideoLink", () => {
  it("accepts a bare id", () => {
    expect(parseVideoLink("  dQw4w9WgXcQ ")).toBe("dQw4w9WgXcQ");
  });

  it("reads YouTube links", () => {
    expect(
      parseVideoLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42"),
    ).toBe("dQw4w9WgXcQ");
    expect(
      parseVideoLink("https://www.youtube.com/watch?list=PL1&v=dQw4w9WgXcQ"),
    ).toBe("dQw4w9WgXcQ");
    expect(parseVideoLink("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(parseVideoLink("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
    expect(parseVideoLink("https://www.youtube.com/live/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("reads owntube watch links", () => {
    expect(parseVideoLink("http://192.168.1.11:3000/watch/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("rejects anything else", () => {
    expect(parseVideoLink("")).toBeNull();
    expect(parseVideoLink("not a video")).toBeNull();
    expect(parseVideoLink("dQw4w9WgXcQQ")).toBeNull();
    expect(parseVideoLink("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(
      parseVideoLink(
        "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
      ),
    ).toBeNull();
  });
});
