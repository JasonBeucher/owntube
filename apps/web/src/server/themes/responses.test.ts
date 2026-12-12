import { describe, expect, it } from "vitest";
import {
  normalizeClassification,
  normalizeThemeProposals,
} from "@/server/themes/responses";

describe("normalizeThemeProposals", () => {
  it("builds slugs and keeps descriptions and examples", () => {
    const themes = normalizeThemeProposals(
      {
        themes: [
          {
            id: "jeuxvideo",
            name: " Jeux  vidéo ",
            description: "Créateurs gaming variés",
            examples: ["GOTAGA", "Wankil", "GOTAGA", ""],
          },
          { name: "High-tech" },
        ],
      },
      [],
      16,
    );
    expect(themes).toEqual([
      {
        slug: "jeuxvideo",
        name: "Jeux vidéo",
        description: "Créateurs gaming variés",
        examples: ["GOTAGA", "Wankil"],
      },
      { slug: "high-tech", name: "High-tech", description: "", examples: [] },
    ]);
  });

  it("drops reserved names and themes the user already has", () => {
    const themes = normalizeThemeProposals(
      {
        themes: [
          { name: "Autre" },
          { name: "Découverte" },
          { id: "tech", name: "TECH" },
          { id: "tech", name: "Science" },
        ],
      },
      [{ slug: "tech", name: "Tech" }],
      16,
    );
    expect(themes.map((theme) => [theme.slug, theme.name])).toEqual([
      ["tech-2", "Science"],
    ]);
  });

  it("never takes the reserved other slug and stops at the maximum", () => {
    const themes = normalizeThemeProposals(
      {
        themes: [
          { id: "other", name: "Divers" },
          { name: "Musique" },
          { name: "Cuisine" },
        ],
      },
      [],
      2,
    );
    expect(themes.map((theme) => theme.slug)).toEqual(["other-2", "musique"]);
  });
});

describe("normalizeClassification", () => {
  const slugs = new Set(["jeux-video", "high-tech"]);

  it("reads a theme, a second theme and the confidence", () => {
    expect(
      normalizeClassification(
        { theme: "jeux-video", theme2: "high-tech", confidence: 0.8 },
        slugs,
      ),
    ).toEqual({
      themeSlug: "jeux-video",
      secondarySlug: "high-tech",
      confidence: 0.8,
    });
  });

  it("sends an unknown or other theme to the Other group", () => {
    expect(
      normalizeClassification(
        { theme: "other", theme2: "high-tech", confidence: 0.3 },
        slugs,
      ),
    ).toEqual({ themeSlug: null, secondarySlug: null, confidence: 0.3 });
    expect(
      normalizeClassification({ theme: "cuisine" }, slugs)?.themeSlug,
    ).toBeNull();
  });

  it("drops a second theme equal to the first and clamps the confidence", () => {
    expect(
      normalizeClassification(
        { theme: "High-tech", theme2: "high-tech", confidence: "1.4" },
        slugs,
      ),
    ).toEqual({ themeSlug: "high-tech", secondarySlug: null, confidence: 1 });
  });

  it("returns null without an entry", () => {
    expect(normalizeClassification(undefined, slugs)).toBeNull();
    expect(normalizeClassification("high-tech", slugs)).toBeNull();
  });
});
