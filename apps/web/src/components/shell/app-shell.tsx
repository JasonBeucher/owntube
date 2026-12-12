"use client";

import { Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import cinema from "@/components/cinema/cinema.module.css";
import { CinemaHeader } from "@/components/cinema/cinema-header";
import { SearchBox } from "@/components/search/search-box";
import {
  AccountMenu,
  type ShellAccount,
} from "@/components/shell/account-menu";
import { BrandLogo } from "@/components/shell/brand-logo";
import {
  isNavItemActive,
  NAV_ITEMS,
  type NavItem,
} from "@/components/shell/nav-items";
import { IconButton } from "@/components/ui/button";
import {
  IconHome,
  IconHomeFilled,
  IconLibrary,
  IconSearch,
  IconShorts,
  IconSubscriptions,
} from "@/components/ui/icons";
import { Toaster } from "@/components/ui/toast";
import { recordPathname } from "@/lib/in-app-navigation";
import { cn } from "@/lib/utils";
import { MiniPlayer } from "@/player/ui/mini-player";

const display = Barlow_Condensed({
  weight: "700",
  subsets: ["latin"],
  variable: "--cinema-title",
});

/** Routes whose top artwork runs under a transparent header. */
function hasHeroUnderHeader(pathname: string): boolean {
  return pathname.startsWith("/channel/");
}

function NavIcon({ item, active }: { item: NavItem; active: boolean }) {
  switch (item.icon) {
    case "home":
      return active ? <IconHomeFilled size={22} /> : <IconHome size={22} />;
    case "subscriptions":
      return <IconSubscriptions size={22} />;
    case "shorts":
      return <IconShorts size={22} />;
    case "library":
      return <IconLibrary size={22} />;
  }
}

function useScrolledPastTop(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return scrolled;
}

export function AppShell({
  account,
  children,
}: {
  account: ShellAccount;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const scrolled = useScrolledPastTop();
  const transparentHeader = hasHeroUnderHeader(pathname) && !scrolled;
  const navItems = NAV_ITEMS.filter((item) => account || !item.requiresAccount);
  const isHome = pathname === "/";
  const isShorts = pathname === "/shorts";
  const isWatch = pathname.startsWith("/watch/");

  useEffect(() => {
    recordPathname(pathname);
  }, [pathname]);

  if (isHome)
    return (
      <div className={`${cinema.screen} ${display.variable}`}>
        <a className={cinema.skip} href="#main">
          Skip to content
        </a>
        <CinemaHeader account={account} />
        <main id="main">{children}</main>
        <MiniPlayer aboveTabBar />
        <Toaster />
      </div>
    );
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-card focus:bg-inverse focus:px-4 focus:py-2 focus:text-inverse-fg"
      >
        Skip to content
      </a>

      <header
        className={cn(
          "fixed inset-x-0 top-0 z-40 transition-colors duration-200",
          transparentHeader
            ? "bg-gradient-to-b from-[rgb(var(--scrim)/0.7)] to-transparent text-white"
            : "border-b border-line bg-bg/92 backdrop-blur-md",
          // The watch page player and the Shorts page run edge to edge with
          // their own back button.
          (isWatch || isShorts) && "hidden",
        )}
      >
        <div className="gutter flex h-14 items-center gap-6 md:h-[72px] lg:gap-9">
          <BrandLogo markSize={28} />
          <nav
            aria-label="Main"
            className="hidden items-center gap-6 text-md font-medium md:flex"
          >
            {navItems.map((item) => {
              const active = isNavItemActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative py-2 transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full",
                    active
                      ? "font-bold after:bg-current"
                      : transparentHeader
                        ? "text-white/80 hover:text-white"
                        : "text-fg-2 hover:text-fg",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <SearchBox className="hidden w-[min(380px,32vw)] lg:block" />
            <IconButton
              asChild
              label="Search"
              className={cn("lg:hidden", transparentHeader && "text-white")}
            >
              <Link href="/search">
                <IconSearch size={22} />
              </Link>
            </IconButton>
            <AccountMenu account={account} />
          </div>
        </div>
      </header>

      <main
        id="main"
        className={cn(
          "pb-[calc(72px+env(safe-area-inset-bottom))] md:pb-16",
          hasHeroUnderHeader(pathname) || isWatch
            ? "pt-0"
            : "pt-14 md:pt-[72px]",
          isShorts && "max-md:pt-0",
          isWatch && "max-md:pb-6",
        )}
      >
        {children}
      </main>

      <MiniPlayer aboveTabBar={!isWatch} />

      <nav
        aria-label="Main"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-bg/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden",
          isWatch && "hidden",
        )}
      >
        {navItems.map((item) => {
          const active = isNavItemActive(item.href, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold",
                active ? "text-fg" : "text-muted",
              )}
            >
              <NavIcon item={item} active={active} />
              {item.shortLabel}
            </Link>
          );
        })}
      </nav>

      <Toaster />
    </div>
  );
}
