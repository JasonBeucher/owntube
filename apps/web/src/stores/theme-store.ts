"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  DEFAULT_HOME_LAYOUT,
  DEFAULT_VISUAL_THEME,
  type HomeLayout,
  isHomeLayout,
  isVisualTheme,
  migrateLegacyVisualTheme,
  THEME_STORAGE_KEY,
  type VisualTheme,
} from "@/lib/theme-appearance";

export type { VisualTheme };

type ThemeState = {
  visualTheme: VisualTheme;
  homeLayout: HomeLayout;
  setVisualTheme: (visualTheme: VisualTheme) => void;
  setHomeLayout: (homeLayout: HomeLayout) => void;
};

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      visualTheme: DEFAULT_VISUAL_THEME,
      homeLayout: DEFAULT_HOME_LAYOUT,
      setVisualTheme: (visualTheme) => set({ visualTheme }),
      setHomeLayout: (homeLayout) => set({ homeLayout }),
    }),
    {
      name: THEME_STORAGE_KEY,
      // v0 stored the retired light/dark mode and the old styles
      // (default, terminal, aurora, sky).
      version: 1,
      migrate: (persisted) => {
        const legacy = (persisted ?? {}) as Record<string, unknown>;
        return {
          visualTheme: migrateLegacyVisualTheme(legacy),
          homeLayout: isHomeLayout(legacy.homeLayout)
            ? legacy.homeLayout
            : DEFAULT_HOME_LAYOUT,
        };
      },
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<ThemeState>;
        return {
          ...current,
          visualTheme: isVisualTheme(stored.visualTheme)
            ? stored.visualTheme
            : current.visualTheme,
          homeLayout: isHomeLayout(stored.homeLayout)
            ? stored.homeLayout
            : current.homeLayout,
        };
      },
    },
  ),
);
