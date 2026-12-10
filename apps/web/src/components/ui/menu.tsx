"use client";

import Link from "next/link";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useId,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

type TriggerProps = {
  ref: RefObject<HTMLButtonElement | null>;
  popoverTarget: string;
  "aria-haspopup": "menu";
  "aria-controls": string;
};

/**
 * Dropdown menu on the native Popover API: it renders in the top layer (never
 * clipped by a scrolling rail), closes on outside click and Escape, and gives
 * focus back to its trigger.
 */
export function Menu({
  label,
  trigger,
  children,
  align = "end",
  className,
}: {
  label: string;
  trigger: (props: TriggerProps) => ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
}) {
  const id = useId();
  const menuId = `menu${id.replace(/:/g, "")}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const triggerEl = triggerRef.current;
    const menuEl = menuRef.current;
    if (!triggerEl || !menuEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const menuWidth = menuEl.offsetWidth;
    const menuHeight = menuEl.offsetHeight;
    const margin = 8;
    let left = align === "end" ? rect.right - menuWidth : rect.left;
    left = Math.min(
      Math.max(margin, left),
      window.innerWidth - menuWidth - margin,
    );
    const below = rect.bottom + 6;
    const top =
      below + menuHeight > window.innerHeight - margin
        ? Math.max(margin, rect.top - 6 - menuHeight)
        : below;
    menuEl.style.left = `${left}px`;
    menuEl.style.top = `${top}px`;
  }, [align]);

  function items(): HTMLElement[] {
    return Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled])',
      ) ?? [],
    );
  }

  function onToggle(event: React.ToggleEvent<HTMLDivElement>) {
    if (event.newState !== "open") return;
    place();
    items()[0]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = items();
    if (list.length === 0) return;
    const index = list.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === "ArrowDown") next = (index + 1) % list.length;
    else if (event.key === "ArrowUp")
      next = (index - 1 + list.length) % list.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = list.length - 1;
    else if (event.key === "Tab") {
      menuRef.current?.hidePopover();
      return;
    }
    if (next === null) return;
    event.preventDefault();
    list[next]?.focus();
  }

  return (
    <>
      {trigger({
        ref: triggerRef,
        popoverTarget: menuId,
        "aria-haspopup": "menu",
        "aria-controls": menuId,
      })}
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        role="menu"
        aria-label={label}
        onToggle={onToggle}
        onKeyDown={onKeyDown}
        className={cn(
          "fixed m-0 min-w-56 rounded-panel border border-line bg-surface p-1.5 text-fg shadow-float",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}

const itemClass =
  "flex min-h-11 w-full items-center gap-3 rounded-card px-3 text-left text-md text-fg hover:bg-raised focus-visible:bg-raised focus-visible:outline-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-muted";

function closeOwningMenu(element: HTMLElement) {
  element.closest<HTMLElement>("[popover]")?.hidePopover();
}

export function MenuItem({
  icon,
  children,
  onSelect,
  disabled,
  tone,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  tone?: "danger";
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      disabled={disabled}
      onClick={(event) => {
        closeOwningMenu(event.currentTarget);
        onSelect();
      }}
      className={cn(itemClass, tone === "danger" && "text-live")}
    >
      {icon}
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

export function MenuLink({
  icon,
  href,
  children,
}: {
  icon?: ReactNode;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      tabIndex={-1}
      onClick={(event) => closeOwningMenu(event.currentTarget)}
      className={itemClass}
    >
      {icon}
      <span className="min-w-0 flex-1">{children}</span>
    </Link>
  );
}

export function MenuSeparator() {
  return <hr className="my-1.5 border-line" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <div className="px-3 pt-2 pb-1 text-xs font-bold tracking-[0.08em] text-muted uppercase">
      {children}
    </div>
  );
}
