import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const chipClass =
  "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors";

function chipState(selected: boolean) {
  return selected
    ? "bg-inverse text-inverse-fg"
    : "bg-raised text-fg-2 hover:bg-raised-hover hover:text-fg";
}

/** Toggle chip for filters. */
export function Chip({
  selected = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(chipClass, chipState(selected), className)}
      {...props}
    />
  );
}

/** Chip that navigates (region, sort order kept in the URL). */
export function ChipLink({
  href,
  selected = false,
  children,
  className,
}: {
  href: string;
  selected?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "page" : undefined}
      className={cn(chipClass, chipState(selected), className)}
    >
      {children}
    </Link>
  );
}
