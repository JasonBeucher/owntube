/**
 * owntube TV design tokens. Dark-only (10-foot UIs are watched in dim rooms),
 * brand values mirror `--brand` / backgrounds from apps/web globals.css.
 * Sizes are in dp for a 960×540 logical screen (1080p TV at xhdpi).
 */
export const colors = {
  background: "hsl(240, 5%, 4%)",
  backgroundRaised: "hsl(240, 5%, 7%)",
  surface: "hsl(240, 4%, 11%)",
  surfaceStrong: "hsl(240, 4%, 16%)",
  border: "hsla(0, 0%, 100%, 0.1)",
  text: "hsl(0, 0%, 96%)",
  textMuted: "hsl(0, 0%, 68%)",
  textDim: "hsl(0, 0%, 48%)",
  brand: "hsl(350, 90%, 58%)",
  brandSoft: "hsla(350, 90%, 58%, 0.18)",
  onBrand: "hsl(0, 0%, 100%)",
  /** Focused controls invert to a light pill, the strongest cue on a TV. */
  focus: "hsl(0, 0%, 96%)",
  onFocus: "hsl(240, 5%, 6%)",
  black: "hsl(0, 0%, 0%)",
  playerScrimClear: "hsla(240, 5%, 4%, 0)",
  playerScrimSoft: "hsla(240, 5%, 4%, 0.2)",
  scrim: "hsla(240, 5%, 4%, 0.72)",
  scrimStrong: "hsla(240, 5%, 4%, 0.9)",
  badge: "hsla(0, 0%, 0%, 0.8)",
  success: "hsl(142, 71%, 45%)",
  danger: "hsl(0, 84%, 64%)",
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const font = {
  xs: 11,
  sm: 12,
  md: 14,
  lg: 17,
  xl: 22,
  xxl: 30,
  /** Monospace only for technical data (durations, codes) — never titles/nav. */
  mono: "monospace",
} as const;

export const layout = {
  railWidth: 64,
  railExpandedWidth: 216,
  /** TVs overscan; keep content clear of the physical edges. */
  screenPadding: 28,
  cardWidth: 192,
  cardThumbHeight: 108,
  shortCardWidth: 118,
  shortCardThumbHeight: 210,
  channelCardWidth: 120,
  gap: 16,
} as const;
