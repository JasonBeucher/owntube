import { describe, expect, it } from "vitest";
import { slugifyThemeName, uniqueThemeSlug } from "@/lib/home-theme-slug";

describe("slugifyThemeName", () => {
  it("folds accents and joins words with dashes", () => {
    expect(slugifyThemeName("Jeux vidéo")).toBe("jeux-video");
    expect(slugifyThemeName("FPS & esport")).toBe("fps-esport");
    expect(slugifyThemeName("  Cinéma & séries ! ")).toBe("cinema-series");
  });

  it("keeps an id that is already a slug", () => {
    expect(slugifyThemeName("high-tech")).toBe("high-tech");
  });

  it("caps the length without a trailing dash", () => {
    const slug = slugifyThemeName(`${"a".repeat(39)} b`);
    expect(slug).toBe("a".repeat(39));
  });
});

describe("uniqueThemeSlug", () => {
  it("adds a number when the slug is taken", () => {
    expect(uniqueThemeSlug("tech", new Set())).toBe("tech");
    expect(uniqueThemeSlug("tech", new Set(["tech", "tech-2"]))).toBe("tech-3");
  });

  it("falls back to a generic slug", () => {
    expect(uniqueThemeSlug("", new Set())).toBe("theme");
  });
});
