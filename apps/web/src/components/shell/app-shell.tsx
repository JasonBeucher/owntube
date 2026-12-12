"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
  IconClose,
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

/** Routes whose top artwork runs under a transparent header. */
function hasHeroUnderHeader(pathname: string): boolean {
  return pathname.startsWith("/channel/");
}

/** `/` opens the search from anywhere but a field, a menu or a dialog. */
function isSearchShortcut(event: KeyboardEvent): boolean {
  if (event.key !== "/" || event.defaultPrevented) return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  const target = event.target;
  return !(
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, textarea, select, dialog, [popover]"))
  );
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

const CAPSULE_ITEM =
  "inline-flex h-9 items-center justify-center rounded-full px-3 text-sm font-semibold transition-colors lg:px-3.5";

/**
 * The navigation capsule of wider screens: the main sections, then a search
 * button that turns the capsule into the search field. `/` opens it; Escape,
 * the close button, a search or a new page close it.
 */
function NavCapsule({
  items,
  pathname,
}: {
  items: readonly NavItem[];
  pathname: string;
}) {
  // The path the search was opened on: going to another page closes it.
  const [searchPath, setSearchPath] = useState<string | null>(null);
  const searching = searchPath === pathname;
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function openOnShortcut(event: KeyboardEvent) {
      if (!isSearchShortcut(event) || !triggerRef.current?.offsetWidth) return;
      event.preventDefault();
      setSearchPath(pathname);
    }
    window.addEventListener("keydown", openOnShortcut);
    return () => window.removeEventListener("keydown", openOnShortcut);
  }, [pathname]);

  function closeSearch() {
    setSearchPath(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  if (searching) {
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: Escape bubbling from the field closes the search; the field keeps its own keys.
      <div
        className="capsule flex w-[min(560px,46vw)] items-center rounded-full"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) closeSearch();
        }}
      >
        <IconButton label="Close search" onClick={closeSearch}>
          <IconClose size={18} />
        </IconButton>
        <SearchBox
          autoFocus
          onSearch={() => setSearchPath(null)}
          className="min-w-0 flex-1"
        />
      </div>
    );
  }

  return (
    <nav
      aria-label="Main"
      className="capsule flex items-center gap-0.5 rounded-full p-1"
    >
      {items.map((item) => {
        const active = isNavItemActive(item.href, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              CAPSULE_ITEM,
              active
                ? "bg-raised-hover text-fg"
                : "text-fg-2 hover:bg-raised-hover hover:text-fg",
            )}
          >
            {item.label}
          </Link>
        );
      })}
      <button
        ref={triggerRef}
        type="button"
        aria-label="Search"
        aria-keyshortcuts="/"
        title="Search (/)"
        onClick={() => setSearchPath(pathname)}
        className={cn(
          CAPSULE_ITEM,
          "w-10 px-0 text-fg-2 hover:bg-raised-hover hover:text-fg",
        )}
      >
        <IconSearch size={19} />
      </button>
    </nav>
  );
}

/** The same sections as a floating capsule at the bottom of phone screens. */
function PhoneCapsule({
  items,
  pathname,
  className,
}: {
  items: readonly NavItem[];
  pathname: string;
  className?: string;
}) {
  const searchActive = pathname === "/search";
  return (
    <nav
      aria-label="Main"
      className={cn(
        "capsule fixed bottom-[calc(10px+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[min(360px,calc(100%-32px))] -translate-x-1/2 justify-between rounded-full p-1 md:hidden",
        className,
      )}
    >
      {items.map((item) => {
        const active = isNavItemActive(item.href, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "grid h-11 min-w-11 flex-1 place-items-center rounded-full transition-colors",
              active ? "bg-raised-hover text-fg" : "text-fg-2",
            )}
          >
            <NavIcon item={item} active={active} />
          </Link>
        );
      })}
      <Link
        href="/search"
        aria-label="Search"
        aria-current={searchActive ? "page" : undefined}
        className={cn(
          "grid h-11 min-w-11 flex-1 place-items-center rounded-full transition-colors",
          searchActive ? "bg-raised-hover text-fg" : "text-fg-2",
        )}
      >
        <IconSearch size={22} />
      </Link>
    </nav>
  );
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
  const heroUnderHeader = hasHeroUnderHeader(pathname);
  const transparentHeader = heroUnderHeader && !scrolled;
  const navItems = NAV_ITEMS.filter((item) => account || !item.requiresAccount);
  const isShorts = pathname === "/shorts";
  const isWatch = pathname.startsWith("/watch/");

  useEffect(() => {
    recordPathname(pathname);
  }, [pathname]);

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
          "fixed inset-x-0 top-0 z-40 border-b transition-colors duration-200",
          transparentHeader
            ? "border-transparent bg-gradient-to-b from-[rgb(var(--scrim)/0.7)] to-transparent text-white"
            : scrolled
              ? "border-line bg-bg/90 backdrop-blur-md"
              : "border-transparent",
          // The watch page player and the Shorts page run edge to edge with
          // their own back button.
          (isWatch || isShorts) && "hidden",
        )}
      >
        <div className="gutter grid h-14 grid-cols-[1fr_auto] items-center gap-4 md:h-[72px] md:grid-cols-[1fr_auto_1fr]">
          <BrandLogo markSize={28} className="justify-self-start" />
          <div className="hidden md:block">
            <NavCapsule items={navItems} pathname={pathname} />
          </div>
          <div className="justify-self-end">
            <AccountMenu account={account} />
          </div>
        </div>
      </header>

      <main
        id="main"
        className={cn(
          "pb-[calc(88px+env(safe-area-inset-bottom))] md:pb-16",
          heroUnderHeader || isWatch ? "pt-0" : "pt-14 md:pt-[72px]",
          isShorts && "max-md:pt-0",
          isWatch && "max-md:pb-6",
        )}
      >
        {children}
      </main>

      <MiniPlayer aboveTabBar={!isWatch} />

      <PhoneCapsule
        items={navItems}
        pathname={pathname}
        className={isWatch ? "hidden" : undefined}
      />

      <Toaster />
    </div>
  );
}
