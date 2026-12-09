/** Single source of truth for selectable visual styles (switcher, settings UI, Zod schema, boot script). */
export const VISUAL_THEMES = ["day", "sunset", "night", "dawn"] as const;

export type VisualTheme = (typeof VISUAL_THEMES)[number];

export const DEFAULT_VISUAL_THEME: VisualTheme = "day";

export const VISUAL_THEME_LABELS: Record<VisualTheme, string> = {
  day: "Day",
  sunset: "Sunset",
  night: "Night",
  dawn: "Dawn",
};

export const VISUAL_THEME_DESCRIPTIONS: Record<VisualTheme, string> = {
  day: "Blue pixel sky, white clouds, high sun",
  sunset: "Purple to orange bands, low sun",
  night: "Deep navy, stars and a pixel moon",
  dawn: "Lavender and pink, pale morning sun",
};

/** Preview swatches for the style switcher: upper sky, horizon, accent. */
export const VISUAL_THEME_SWATCHES: Record<VisualTheme, readonly string[]> = {
  day: ["#2f6fde", "#9dd0fd", "#ffcf3a"],
  sunset: ["#4a2266", "#ee6a5a", "#ffd36b"],
  night: ["#070b1e", "#263b80", "#7ef0ff"],
  dawn: ["#6b7fd6", "#f5b8c4", "#a88bff"],
};

/** Home page arrangements, all on the same pixel-sky style. */
export const HOME_LAYOUTS = [
  "window",
  "panorama",
  "backdrop",
  "shelves",
  "guide",
  "mosaic",
  "theater",
  "list",
  "drift",
] as const;

export type HomeLayout = (typeof HOME_LAYOUTS)[number];

export const DEFAULT_HOME_LAYOUT: HomeLayout = "theater";

export const HOME_LAYOUT_LABELS: Record<HomeLayout, string> = {
  window: "Window",
  panorama: "Panorama",
  backdrop: "Backdrop",
  shelves: "Shelves",
  guide: "Guide",
  mosaic: "Mosaic",
  theater: "Theater",
  list: "List",
  drift: "Drift",
};

export const HOME_LAYOUT_DESCRIPTIONS: Record<HomeLayout, string> = {
  window: "Featured video in a sky window, grids below",
  panorama: "Full-width sky across the top, video centered",
  backdrop: "Animated sky behind everything, content on panels",
  shelves: "Horizontal rows you scroll sideways",
  guide: "Featured video plus an Up next list, like a TV guide",
  mosaic: "Bento tiles of mixed sizes, titles on the images",
  theater: "One huge video in the sky, then a filmstrip",
  list: "A single centered column of rows, like a reader",
  drift: "Cards float in loose columns over the animated sky",
};

/** Layouts that show the animated sky behind the whole home page. */
export const SKY_BEHIND_LAYOUTS: ReadonlySet<HomeLayout> = new Set([
  "backdrop",
  "drift",
]);

export function isHomeLayout(value: unknown): value is HomeLayout {
  return (
    typeof value === "string" &&
    (HOME_LAYOUTS as readonly string[]).includes(value)
  );
}

export const THEME_STORAGE_KEY = "owntube-theme";

export function isVisualTheme(value: unknown): value is VisualTheme {
  return (
    typeof value === "string" &&
    (VISUAL_THEMES as readonly string[]).includes(value)
  );
}

/**
 * Sky for a theme store persisted before the pixel-sky variants: those kept a
 * light/dark mode next to retired styles, so an explicit dark choice maps to Night.
 */
export function migrateLegacyVisualTheme(
  legacy: Record<string, unknown>,
): VisualTheme {
  if (isVisualTheme(legacy.visualTheme)) return legacy.visualTheme;
  return legacy.theme === "dark" ? "night" : DEFAULT_VISUAL_THEME;
}
