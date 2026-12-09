import {
  DEFAULT_VISUAL_THEME,
  THEME_STORAGE_KEY,
  VISUAL_THEMES,
} from "@/lib/theme-appearance";

/**
 * Runs before paint so the persisted sky applies before hydration. Mirrors
 * `migrateLegacyVisualTheme` for stores saved before the pixel-sky variants.
 */
export function FaviconInitScript() {
  const script = `
(function () {
  try {
    var storageKey = ${JSON.stringify(THEME_STORAGE_KEY)};
    var visualThemes = ${JSON.stringify(VISUAL_THEMES)};
    var visual = ${JSON.stringify(DEFAULT_VISUAL_THEME)};
    var raw = localStorage.getItem(storageKey);
    var state = raw ? JSON.parse(raw).state : null;
    if (state) {
      if (visualThemes.indexOf(state.visualTheme) !== -1) {
        visual = state.visualTheme;
      } else if (state.theme === "dark") {
        visual = "night";
      }
    }
    document.documentElement.dataset.visualTheme = visual;
  } catch (_) {}
})();
`.trim();

  return (
    <script
      // biome-ignore lint/security/noDangerouslySetInnerHtml: inline boot script
      dangerouslySetInnerHTML={{ __html: script }}
    />
  );
}
