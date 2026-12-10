"use client";

import Link from "next/link";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { IconButton } from "@/components/ui/button";
import { IconChevronLeft, IconChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/**
 * A titled horizontal row of items. Scrolls with touch, trackpad, the arrow
 * buttons (pointer devices) or Tab; the row bleeds to the page edges.
 */
export function Rail({
  title,
  subtitle,
  seeAllHref,
  seeAllLabel = "See all",
  actions,
  children,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  seeAllHref?: string;
  seeAllLabel?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  const scrollerRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const updateEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxScroll = scroller.scrollWidth - scroller.clientWidth;
    setEdges({
      start: scroller.scrollLeft <= 4,
      end: scroller.scrollLeft >= maxScroll - 4,
    });
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [updateEdges]);

  function scrollByPage(direction: 1 | -1) {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollBy({
      left: direction * scroller.clientWidth * 0.85,
      behavior: "smooth",
    });
  }

  return (
    <section aria-labelledby={headingId} className={cn("relative", className)}>
      <div className="gutter mb-3.5 flex flex-wrap items-end gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id={headingId} className="font-display text-h2 font-bold">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
          ) : null}
        </div>
        {seeAllHref ? (
          <Link
            href={seeAllHref}
            className="pb-0.5 text-sm font-semibold text-muted hover:text-fg"
          >
            {seeAllLabel}
          </Link>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <div className="hidden gap-1 [@media(hover:hover)]:flex">
            <IconButton
              label="Scroll left"
              size="sm"
              variant="secondary"
              disabled={edges.start}
              onClick={() => scrollByPage(-1)}
            >
              <IconChevronLeft />
            </IconButton>
            <IconButton
              label="Scroll right"
              size="sm"
              variant="secondary"
              disabled={edges.end}
              onClick={() => scrollByPage(1)}
            >
              <IconChevronRight />
            </IconButton>
          </div>
        </div>
      </div>
      <ul
        ref={scrollerRef}
        onScroll={updateEdges}
        className="gutter gutter-scroll no-scrollbar flex snap-x gap-3 overflow-x-auto overscroll-x-contain pt-1 pb-4"
      >
        {children}
      </ul>
    </section>
  );
}

export function RailItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <li className={cn("shrink-0 snap-start", className)}>{children}</li>;
}
