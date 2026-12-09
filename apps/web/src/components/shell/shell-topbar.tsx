"use client";

import type { ReactNode } from "react";
import { BrandLogo } from "@/components/shell/brand-logo";
import {
  ShellMenuButton,
  TOPBAR_OPEN_BUTTON_ID,
} from "@/components/shell/shell-menu-button";
import { TopbarSearch } from "@/components/shell/topbar-search";
import { cn } from "@/lib/utils";

type ShellTopbarProps = {
  sidebarOpen: boolean;
  onOpenMenu: () => void;
  topbarRight: ReactNode;
  hiddenOnMobile?: boolean;
};

export function ShellTopbar({
  sidebarOpen,
  onOpenMenu,
  topbarRight,
  hiddenOnMobile = false,
}: ShellTopbarProps) {
  return (
    <header
      className={cn(
        "z-30 flex h-16 shrink-0 items-center gap-4 bg-[hsl(var(--background))] px-4 md:gap-8 md:px-8",
        hiddenOnMobile && "hidden min-[901px]:flex",
      )}
    >
      {/* Below 901px there is no sidebar, so the logo always stays here. */}
      <div
        className={cn(
          "flex shrink-0 items-center gap-2",
          sidebarOpen && "min-[901px]:hidden",
        )}
      >
        <ShellMenuButton
          id={TOPBAR_OPEN_BUTTON_ID}
          label="Open menu"
          onClick={onOpenMenu}
          className="max-[900px]:hidden"
        />
        <BrandLogo />
      </div>

      <div className="flex min-w-0 flex-1">
        <TopbarSearch />
      </div>

      <div className="hidden shrink-0 items-center justify-end gap-2 min-[901px]:flex">
        {topbarRight}
      </div>
    </header>
  );
}
