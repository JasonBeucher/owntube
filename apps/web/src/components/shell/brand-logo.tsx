"use client";

import Link from "next/link";
import { BrandLogoIcon } from "@/components/shell/brand-logo-icon";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  onNavigate?: () => void;
};

export function BrandLogo({ className, onNavigate }: BrandLogoProps) {
  return (
    <Link
      href="/"
      onClick={onNavigate}
      className={cn("inline-flex items-center gap-2.5", className)}
      aria-label="owntube home"
    >
      <BrandLogoIcon size={26} />
      <span className="truncate font-pixel text-[1.375rem] font-semibold tracking-tight text-[hsl(var(--foreground))] max-sm:hidden">
        owntube
      </span>
    </Link>
  );
}
