"use client";

import { useEffect, useRef } from "react";
import { useThemeStore } from "@/stores/theme-store";
import { trpc } from "@/trpc/react";

/**
 * Keeps `html[data-visual-theme]` on the stored sky and, when signed in,
 * adopts the account's sky. The account value is applied when it first loads
 * or changes (another device), not on every refetch, so a pick that is still
 * being saved is never reverted.
 */
export function ThemeSync({ accountSync }: { accountSync: boolean }) {
  const visualTheme = useThemeStore((state) => state.visualTheme);
  const setVisualTheme = useThemeStore((state) => state.setVisualTheme);
  const { data } = trpc.settings.get.useQuery(undefined, {
    enabled: accountSync,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const accountVisualTheme = data?.visualTheme;
  const appliedAccountThemeRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (
      !accountVisualTheme ||
      appliedAccountThemeRef.current === accountVisualTheme
    ) {
      return;
    }
    appliedAccountThemeRef.current = accountVisualTheme;
    setVisualTheme(accountVisualTheme);
  }, [accountVisualTheme, setVisualTheme]);

  useEffect(() => {
    document.documentElement.dataset.visualTheme = visualTheme;
  }, [visualTheme]);

  return null;
}
