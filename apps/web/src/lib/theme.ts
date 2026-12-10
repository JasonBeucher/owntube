export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

/** Page background per theme, used for the browser chrome (`theme-color`). */
export const THEME_BACKGROUND: Record<ResolvedTheme, string> = {
  dark: "#0A0C11",
  light: "#F6F7F9",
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

/** Applies a preference picked in Settings without waiting for a reload. */
export function applyThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  root.dataset.themePreference = preference;
  root.dataset.theme = resolveTheme(
    preference,
    window.matchMedia("(prefers-color-scheme: light)").matches,
  );
}
