export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

/** Top of the page per theme (`--bg-top`), for the browser chrome (`theme-color`). */
export const THEME_BACKGROUND: Record<ResolvedTheme, string> = {
  dark: "#171F37",
  light: "#DFE5F2",
};

/**
 * Runs in <head> before paint. The server already renders `data-theme` for an
 * explicit preference; for "system" it resolves the OS scheme and follows its changes.
 */
export const THEME_BOOT_SCRIPT = `(function(){var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: light)");function a(){if(d.dataset.themePreference==="system"){d.dataset.theme=m.matches?"light":"dark"}}a();m.addEventListener("change",a)})();`;

export function resolveTheme(
  preference: ThemePreference,
  prefersLight: boolean,
): ResolvedTheme {
  if (preference === "system") return prefersLight ? "light" : "dark";
  return preference;
}

/**
 * Theme a `theme-color` meta should carry. Under "system" the server renders
 * one meta per color scheme, each keeping its own media query.
 */
export function themeColorTheme(
  preference: ThemePreference,
  media: string,
  prefersLight: boolean,
): ResolvedTheme {
  if (preference === "system" && media) {
    return media.includes("light") ? "light" : "dark";
  }
  return resolveTheme(preference, prefersLight);
}

/** Applies a preference picked in Settings without waiting for a reload. */
export function applyThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  const prefersLight = window.matchMedia(
    "(prefers-color-scheme: light)",
  ).matches;
  root.dataset.themePreference = preference;
  root.dataset.theme = resolveTheme(preference, prefersLight);
  for (const meta of document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )) {
    meta.content =
      THEME_BACKGROUND[themeColorTheme(preference, meta.media, prefersLight)];
  }
}
