"use client";

import Link from "next/link";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

const tabClass =
  "relative inline-flex h-11 shrink-0 items-center text-md font-semibold text-muted transition-colors hover:text-fg aria-selected:text-fg aria-[current=page]:text-fg after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:bg-transparent aria-selected:after:bg-fg aria-[current=page]:after:bg-fg";

export type TabOption<T extends string> = {
  value: T;
  label: ReactNode;
};

/** In-page tabs: arrow keys move between tabs, the panel is rendered by the caller. */
export function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
  idPrefix,
  className,
}: {
  label: string;
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  idPrefix: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = options.findIndex((option) => option.value === value);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % options.length;
    else if (event.key === "ArrowLeft")
      next = (index - 1 + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else return;
    event.preventDefault();
    const target = options[next];
    if (!target) return;
    onChange(target.value);
    listRef.current
      ?.querySelector<HTMLButtonElement>(`#${idPrefix}-tab-${target.value}`)
      ?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        "no-scrollbar flex gap-6 overflow-x-auto border-b border-line",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            id={`${idPrefix}-tab-${option.value}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={tabClass}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  idPrefix,
  value,
  children,
  className,
}: {
  idPrefix: string;
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      id={`${idPrefix}-panel`}
      role="tabpanel"
      aria-labelledby={`${idPrefix}-tab-${value}`}
      className={className}
    >
      {children}
    </div>
  );
}

/** Tabs that are routes (channel sections): plain links, the active one marked as the current page. */
export function TabLinks({
  label,
  links,
  activeHref,
  className,
}: {
  label: string;
  links: readonly { href: string; label: ReactNode }[];
  activeHref: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "no-scrollbar flex gap-6 overflow-x-auto border-b border-line",
        className,
      )}
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          scroll={false}
          aria-current={link.href === activeHref ? "page" : undefined}
          className={tabClass}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
