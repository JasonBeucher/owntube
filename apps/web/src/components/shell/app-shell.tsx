"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useCallback, useState } from "react";
import { WatchMiniPlayer } from "@/components/player/watch-mini-player";
import { PixelSky } from "@/components/shell/pixel-sky";
import { ShellBottomNav } from "@/components/shell/shell-bottom-nav";
import {
  SIDEBAR_CLOSE_BUTTON_ID,
  TOPBAR_OPEN_BUTTON_ID,
} from "@/components/shell/shell-menu-button";
import { ShellSidebar } from "@/components/shell/shell-sidebar";
import { ShellTopbar } from "@/components/shell/shell-topbar";
import { StyleSwitcher } from "@/components/shell/style-switcher";
import { useHydrated } from "@/hooks/use-hydrated";
import { SKY_BEHIND_LAYOUTS } from "@/lib/theme-appearance";
import { useThemeStore } from "@/stores/theme-store";

/**
 * Each sidebar toggle disappears (or turns inert) once used, so focus moves to
 * the other one after the re-render instead of dropping to <body>.
 */
function focusAfterRender(elementId: string) {
  window.requestAnimationFrame(() => {
    document.getElementById(elementId)?.focus();
  });
}

type AppShellProps = {
  children: ReactNode;
  topbarRight: ReactNode;
  bottomNavAccount: ReactNode;
  isLoggedIn: boolean;
};

export function AppShell({
  children,
  topbarRight,
  bottomNavAccount,
  isLoggedIn,
}: AppShellProps) {
  const pathname = usePathname();
  const isShortsRoute =
    pathname === "/shorts" || pathname.startsWith("/shorts?");
  // The sidebar only exists from 901px up (below that the bottom nav takes
  // over), so it starts open and the server render already matches desktop.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
    focusAfterRender(TOPBAR_OPEN_BUTTON_ID);
  }, []);
  const openSidebar = useCallback(() => {
    setSidebarOpen(true);
    focusAfterRender(SIDEBAR_CLOSE_BUTTON_ID);
  }, []);
  const homeLayout = useThemeStore((state) => state.homeLayout);
  const hydrated = useHydrated();
  // The Backdrop and Drift home layouts show the animated sky behind the scrolling page.
  const skyBackdrop =
    hydrated && pathname === "/" && SKY_BEHIND_LAYOUTS.has(homeLayout);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <ShellSidebar
        open={sidebarOpen}
        onClose={closeSidebar}
        isLoggedIn={isLoggedIn}
      />
      <div className="relative flex min-w-0 flex-1 flex-col">
        {skyBackdrop ? (
          <div className="ot-sky-block absolute inset-0" aria-hidden>
            <PixelSky />
          </div>
        ) : null}
        <ShellTopbar
          sidebarOpen={sidebarOpen}
          onOpenMenu={openSidebar}
          topbarRight={topbarRight}
          hiddenOnMobile={isShortsRoute}
        />
        <div
          className={
            isShortsRoute
              ? "relative min-h-0 flex-1 overflow-hidden"
              : "relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
          }
        >
          {children}
        </div>
        <ShellBottomNav account={bottomNavAccount} />
      </div>
      <WatchMiniPlayer isLoggedIn={isLoggedIn} />
      <StyleSwitcher isLoggedIn={isLoggedIn} hidden={isShortsRoute} />
    </div>
  );
}
