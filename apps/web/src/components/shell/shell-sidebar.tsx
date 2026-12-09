"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FriendsUnseenBadge } from "@/components/friends/friends-unseen-badge";
import { BrandLogo } from "@/components/shell/brand-logo";
import {
  activeForPath,
  SECONDARY_NAV,
  SIDEBAR_NAV,
} from "@/components/shell/nav-config";
import {
  ShellMenuButton,
  SIDEBAR_CLOSE_BUTTON_ID,
} from "@/components/shell/shell-menu-button";
import { SidebarSubscriptions } from "@/components/shell/sidebar-subscriptions";
import { cn } from "@/lib/utils";

const SHELL_SIDEBAR_WIDTH_PX = 232;

type ShellSidebarProps = {
  open: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
};

/** Floor-plan directory: text-only rooms on the same wall as the content. */
export function ShellSidebar({ open, onClose, isLoggedIn }: ShellSidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      aria-hidden={!open}
      inert={!open}
      style={{ width: open ? SHELL_SIDEBAR_WIDTH_PX : 0 }}
      className="hidden h-full shrink-0 flex-col overflow-hidden transition-[width] duration-200 ease-out min-[901px]:flex"
    >
      <div
        className="flex h-full min-h-0 flex-col"
        style={{ width: SHELL_SIDEBAR_WIDTH_PX }}
      >
        <div className="flex h-16 shrink-0 items-center gap-2 pl-4 pr-3">
          <ShellMenuButton
            id={SIDEBAR_CLOSE_BUTTON_ID}
            label="Close menu"
            onClick={onClose}
          />
          <BrandLogo className="min-w-0" />
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-6 pb-6 pt-6">
          <nav aria-label="Main" className="flex flex-col">
            {SIDEBAR_NAV.map((n) => {
              const active = activeForPath(pathname, n.href, n.key);
              return (
                <Link
                  key={n.key}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "ot-shell-nav-link",
                    active && "ot-shell-nav-link--active",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{n.label}</span>
                  {n.key === "friends" ? (
                    <FriendsUnseenBadge enabled={isLoggedIn} />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <nav
            aria-label="Library"
            className="mt-6 flex flex-col border-t border-[hsl(var(--border))] pt-6"
          >
            {SECONDARY_NAV.map((n) => {
              const active = pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "ot-shell-nav-link",
                    active && "ot-shell-nav-link--active",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          {isLoggedIn ? (
            <section
              aria-label="Following"
              className="mt-6 border-t border-[hsl(var(--border))] pt-6"
            >
              <h2 className="pb-3 text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                Following
              </h2>
              <SidebarSubscriptions enabled={isLoggedIn} />
            </section>
          ) : null}

          <p className="mt-auto pt-8 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
            Selected on this server from your own history. No tracking.
          </p>
        </div>
      </div>
    </aside>
  );
}
