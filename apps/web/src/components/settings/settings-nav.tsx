"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";
import { activeSectionId } from "@/components/settings/active-section";
import { cn } from "@/lib/utils";

export type SettingsNavItem = { id: string; label: string };

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Section links: a sticky strip of chips on phones and tablets, a sticky
 * column from the desktop size. The section in view is marked as current.
 */
export function SettingsNav({ items }: { items: readonly SettingsNavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const elements = items
        .map((item) => document.getElementById(item.id))
        .filter((element): element is HTMLElement => element !== null);
      const first = elements[0];
      if (!first) return;
      // Just past where a nav jump lands the section, so a jump marks it.
      const line =
        Number.parseFloat(getComputedStyle(first).scrollMarginTop) + 8;
      const root = document.documentElement;
      const atBottom =
        window.innerHeight + window.scrollY >= root.scrollHeight - 2;
      const next = activeSectionId(
        elements.map((element) => ({
          id: element.id,
          top: element.getBoundingClientRect().top,
        })),
        line,
        atBottom,
      );
      if (next) setActive(next);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [items]);

  // Keeps the current chip in view when the strip scrolls sideways.
  useEffect(() => {
    const strip = stripRef.current;
    const link = strip?.querySelector<HTMLElement>(
      `[data-section="${active}"]`,
    );
    if (!strip || !link || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({
      left: link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [active]);

  function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
    window.history.replaceState(null, "", `#${id}`);
    document.getElementById(`${id}-title`)?.focus({ preventScroll: true });
  }

  return (
    <nav
      aria-label="Settings sections"
      className="sticky top-14 z-30 -mx-4 border-b border-line bg-bg/92 backdrop-blur-md sm:-mx-6 md:top-[72px] lg:top-[104px] lg:mx-0 lg:self-start lg:border-0 lg:bg-transparent lg:backdrop-blur-none"
    >
      <div
        ref={stripRef}
        className="no-scrollbar relative flex gap-2 overflow-x-auto px-4 py-2.5 sm:px-6 lg:flex-col lg:gap-1 lg:overflow-visible lg:p-0"
      >
        {items.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            data-section={item.id}
            aria-current={active === item.id ? "true" : undefined}
            onClick={(event) => jump(event, item.id)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center rounded-full bg-raised px-4 text-sm font-semibold whitespace-nowrap text-fg-2 transition-colors hover:bg-raised-hover hover:text-fg",
              "aria-[current=true]:bg-inverse aria-[current=true]:text-inverse-fg",
              "lg:h-11 lg:rounded-card lg:bg-transparent lg:px-3.5 lg:text-md lg:font-medium lg:hover:bg-raised",
              "lg:aria-[current=true]:bg-raised lg:aria-[current=true]:font-bold lg:aria-[current=true]:text-fg",
            )}
          >
            {item.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
