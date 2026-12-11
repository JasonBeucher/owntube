import { describe, expect, it } from "vitest";
import { resolveTheme, themeColorTheme } from "@/lib/theme";

describe("themeColorTheme", () => {
  it("keeps each scheme's meta on its own scheme under system", () => {
    expect(
      themeColorTheme("system", "(prefers-color-scheme: light)", false),
    ).toBe("light");
    expect(
      themeColorTheme("system", "(prefers-color-scheme: dark)", true),
    ).toBe("dark");
  });

  it("gives every meta the chosen theme otherwise", () => {
    expect(themeColorTheme("dark", "(prefers-color-scheme: light)", true)).toBe(
      "dark",
    );
    expect(themeColorTheme("light", "", false)).toBe("light");
  });

  it("resolves a meta without media from the current scheme", () => {
    expect(themeColorTheme("system", "", true)).toBe("light");
  });
});

describe("resolveTheme", () => {
  it("keeps an explicit preference whatever the system says", () => {
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("follows the system scheme when asked to", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
  });
});
