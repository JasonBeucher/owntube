"use client";

import { useCallback } from "react";
import { useHydrated } from "@/hooks/use-hydrated";
import {
  DEFAULT_VISUAL_THEME,
  isVisualTheme,
  type VisualTheme,
} from "@/lib/theme-appearance";
import { useThemeStore } from "@/stores/theme-store";
import { trpc } from "@/trpc/react";

/**
 * The active sky and its setter, shared by the floating switcher and
 * Settings → Appearance: the pick applies locally at once and, when signed in,
 * is saved to the account so other devices pick it up (see `ThemeSync`).
 */
export function useVisualThemePreference(isLoggedIn: boolean) {
  const hydrated = useHydrated();
  const storedVisualTheme = useThemeStore((state) => state.visualTheme);
  const setStoredVisualTheme = useThemeStore((state) => state.setVisualTheme);
  const utils = trpc.useUtils();
  const { mutate: saveToAccount } = trpc.settings.update.useMutation({
    onSuccess: () => utils.settings.get.invalidate(),
  });

  const visualTheme: VisualTheme =
    hydrated && isVisualTheme(storedVisualTheme)
      ? storedVisualTheme
      : DEFAULT_VISUAL_THEME;

  const setVisualTheme = useCallback(
    (value: VisualTheme) => {
      setStoredVisualTheme(value);
      if (isLoggedIn) saveToAccount({ visualTheme: value });
    },
    [isLoggedIn, saveToAccount, setStoredVisualTheme],
  );

  return { visualTheme, setVisualTheme };
}
