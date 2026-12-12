"use client";

import Link from "next/link";
import {
  type FocusEvent,
  type KeyboardEvent,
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

/** A round arrow laid over a row's edge, shown while the row is hovered. */
const RAIL_ARROW =
  "absolute top-[var(--rail-arrow-y,50%)] z-20 hidden -translate-y-1/2 opacity-0 shadow-float transition-[opacity,background-color] enabled:group-hover/rail:opacity-100 enabled:focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-0 [&_svg]:transition-transform [@media(hover:hover)]:inline-flex";

/**
 * A titled horizontal row of items. Scrolls with touch, trackpad, the arrows
 * over its edges (pointer devices), Tab or the Left and Right keys; the row
 * bleeds to the page edges.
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
  const frameRef = useRef<HTMLDivElement>(null);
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

  /** The arrows sit level with the middle of the items' pictures. */
  const placeArrows = useCallback(() => {
    const frame = frameRef.current;
    const scroller = scrollerRef.current;
    if (!frame || !scroller) return;
    const media =
      scroller.querySelector<HTMLElement>("[data-rail-media]") ??
      scroller.querySelector<HTMLElement>(":scope > li");
    if (!media) return;
    const middle =
      media.getBoundingClientRect().top -
      frame.getBoundingClientRect().top +
      media.offsetHeight / 2;
    frame.style.setProperty("--rail-arrow-y", `${Math.round(middle)}px`);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => {
      updateEdges();
      placeArrows();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    // Items arriving or leaving change the scroll width, not the row's size.
    const mutations = new MutationObserver(update);
    mutations.observe(scroller, { childList: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [updateEdges, placeArrows]);

  /** Left and Right move between items, past the controls inside each one. */
  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    const target = event.target as HTMLElement;
    // Fields, menus and dialogs opened from an item keep their own arrows.
    if (target.closest("input, textarea, select, dialog, [popover]")) return;
    const item = target.closest("li");
    if (!item || item.parentElement !== event.currentTarget) return;
    const sibling =
      event.key === "ArrowRight"
        ? item.nextElementSibling
        : item.previousElementSibling;
    const focusable = sibling?.querySelector<HTMLElement>(
      "a[href], button:not([disabled])",
    );
    if (!focusable) return;
    event.preventDefault();
    focusable.focus();
  }

  /** An item reached by keyboard scrolls fully into view; a click doesn't. */
  function onFocus(event: FocusEvent<HTMLUListElement>) {
    const target = event.target as HTMLElement;
    if (!target.matches(":focus-visible")) return;
    const item = target.closest("li");
    if (!item || item.parentElement !== event.currentTarget) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    item.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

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
        {actions ? (
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        ) : null}
      </div>
      <div ref={frameRef} className="group/rail relative">
        <ul
          ref={scrollerRef}
          onScroll={updateEdges}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          className="gutter gutter-scroll no-scrollbar flex snap-x gap-3 overflow-x-auto overscroll-x-contain pt-1 pb-4"
        >
          {children}
        </ul>
        <IconButton
          label="Scroll left"
          variant="overlay"
          disabled={edges.start}
          onClick={() => scrollByPage(-1)}
          className={cn(
            RAIL_ARROW,
            "left-2 hover:[&_svg]:-translate-x-0.5 lg:left-3",
          )}
        >
          <IconChevronLeft />
        </IconButton>
        <IconButton
          label="Scroll right"
          variant="overlay"
          disabled={edges.end}
          onClick={() => scrollByPage(1)}
          className={cn(
            RAIL_ARROW,
            "right-2 hover:[&_svg]:translate-x-0.5 lg:right-3",
          )}
        >
          <IconChevronRight />
        </IconButton>
      </div>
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
