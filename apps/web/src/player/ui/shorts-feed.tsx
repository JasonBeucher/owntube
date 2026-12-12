"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronUp,
} from "@/components/ui/icons";
import { hasInAppHistory } from "@/lib/in-app-navigation";
import {
  activeIndexFromScroll,
  shortSlot,
  shortsCommandForKey,
} from "@/player/core/shorts-feed";
import { usePlayerEngine } from "@/player/react/player-context";
import { useShortsFeed } from "@/player/react/use-shorts-feed";
import { useShortsPlayers } from "@/player/react/use-shorts-players";
import { planVideoId, ShortSlide } from "@/player/ui/short-slide";
import type { PlaybackPlanResult } from "@/server/playback/plan.types";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Plans are fetched this many shorts ahead of the active one. */
const PLAN_AHEAD = 2;

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

function FullScreenMessage({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="absolute inset-0 grid place-items-center p-6 text-center">
      <div className="flex max-w-sm flex-col items-center gap-4">
        <p className="text-lg font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

export type ShortsFeedProps = {
  region: string;
  initialItems: UnifiedVideo[];
  initialCursor: string | null | undefined;
  initialExcluded: string[];
  /** `?v=`: the short a shared link opened, first in the list. */
  initialVideoId?: string;
  /** The first short's plan, built with the page. */
  initialPlan?: PlaybackPlanResult;
  signedIn: boolean;
};

/**
 * The Shorts page: one short per screen, snapping as the viewer scrolls,
 * swipes or presses the arrows. Each short leaving the screen counts as
 * seen, so it doesn't come back in later pages or visits. The address
 * follows the active short, so it can be shared or reopened.
 */
export function ShortsFeed({
  region,
  initialItems,
  initialCursor,
  initialExcluded,
  initialVideoId,
  initialPlan,
  signedIn,
}: ShortsFeedProps) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const feed = useShortsFeed({
    region,
    initialItems,
    initialCursor,
    initialExcluded,
    keepVideoId: initialVideoId,
    activeIndex,
    signedIn,
  });
  const { engines, muted, setMuted } = useShortsPlayers(signedIn);
  const mainEngine = usePlayerEngine();

  // The mini player is hidden here: the video it was playing waits, paused.
  useEffect(() => {
    mainEngine?.pause();
  }, [mainEngine]);
  const { items, markSeen } = feed;
  // Once the feed has nothing more, a last screen says so.
  const slideCount = items.length + (feed.finished && items.length > 0 ? 1 : 0);
  const active = items[activeIndex];
  const activeSlot = engines.length
    ? shortSlot(activeIndex, activeIndex, engines.length)
    : null;
  const activeEngine = activeSlot ? (engines[activeSlot.engine] ?? null) : null;

  // The list can shrink once on mount, when shorts seen on this device drop out.
  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, slideCount - 1)));
  }, [slideCount]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const root = scrollRef.current;
      if (!root || slideCount === 0) return;
      const target = Math.min(slideCount - 1, Math.max(0, index));
      root.scrollTo({ top: target * root.clientHeight, behavior: "smooth" });
    },
    [slideCount],
  );

  // Follow the scroll: the slide nearest the top is the active one.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setActiveIndex(
          activeIndexFromScroll(root.scrollTop, root.clientHeight, slideCount),
        );
      });
    };
    root.addEventListener("scroll", sync, { passive: true });
    const resize = new ResizeObserver(sync);
    resize.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("scroll", sync);
      resize.disconnect();
    };
  }, [slideCount]);

  // The address names the active short.
  const activeId = active?.videoId;
  useEffect(() => {
    if (!activeId) return;
    const url = `/shorts?v=${encodeURIComponent(activeId)}`;
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(window.history.state, "", url);
    }
  }, [activeId]);

  // A short the viewer scrolled past, or left the page on, counts as seen.
  const shownRef = useRef<UnifiedVideo | null>(null);
  useEffect(() => {
    const previous = shownRef.current;
    if (previous && previous.videoId !== active?.videoId) markSeen(previous);
    shownRef.current = active ?? null;
  }, [active, markSeen]);
  useEffect(() => {
    const flush = () => {
      if (shownRef.current) markSeen(shownRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, [markSeen]);

  // A finished short moves on to the next one.
  useEffect(() => {
    if (!activeEngine || !activeId) return;
    return activeEngine.store.subscribe((state, previous) => {
      if (
        state.media.status === "ended" &&
        previous.media.status !== "ended" &&
        state.plan?.videoId === activeId
      ) {
        scrollToIndex(activeIndex + 1);
      }
    });
  }, [activeEngine, activeId, activeIndex, scrollToIndex]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTyping(event.target)) return;
      if (document.querySelector("dialog[open]")) return;
      const command = shortsCommandForKey(event);
      if (!command) return;
      event.preventDefault();
      if (command === "previous") scrollToIndex(activeIndex - 1);
      else if (command === "next") scrollToIndex(activeIndex + 1);
      else if (command === "toggle-play") activeEngine?.togglePlay();
      else setMuted(!muted);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeEngine, activeIndex, muted, scrollToIndex, setMuted]);

  const back = () => {
    if (hasInAppHistory()) router.back();
    else router.push("/");
  };

  let body: ReactNode;
  if (items.length === 0) {
    const problem = feed.problem;
    body =
      feed.loading || (!problem && !feed.finished) ? (
        <output
          aria-label="Loading shorts"
          className="absolute inset-0 grid place-items-center"
        >
          <span className="size-12 animate-spin rounded-full border-4 border-fg/20 border-t-fg" />
        </output>
      ) : (
        <FullScreenMessage title={problem?.message ?? "No shorts right now."}>
          {problem?.noSource ? (
            <p className="text-sm text-fg-2">
              No video source is set up.{" "}
              <Link href="/settings" className="font-semibold underline">
                Add one in Settings
              </Link>
              .
            </p>
          ) : null}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={feed.retry}
              className="h-11 rounded-card bg-fg px-5 font-semibold text-bg hover:opacity-90"
            >
              Try again
            </button>
            <Link
              href="/"
              className="h-11 rounded-card bg-raised px-5 leading-11 font-semibold hover:bg-line"
            >
              Back to Home
            </Link>
          </div>
        </FullScreenMessage>
      );
  } else {
    body = (
      <div
        ref={scrollRef}
        className="absolute inset-0 snap-y snap-mandatory overflow-y-auto overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((video, index) => {
          const slot = engines.length
            ? shortSlot(index, activeIndex, engines.length)
            : null;
          const offset = index - activeIndex;
          return (
            <div key={video.videoId} className="h-full">
              <ShortSlide
                video={video}
                engine={slot ? (engines[slot.engine] ?? null) : null}
                role={slot?.role ?? null}
                fetchPlan={offset >= -1 && offset <= PLAN_AHEAD}
                initialPlan={
                  initialPlan && planVideoId(initialPlan) === video.videoId
                    ? initialPlan
                    : undefined
                }
                muted={muted}
                onToggleMute={() => setMuted(!muted)}
                signedIn={signedIn}
              />
            </div>
          );
        })}
        {feed.loading ? (
          <output
            aria-label="Loading more shorts"
            className="flex h-16 items-center justify-center text-sm text-fg-2"
          >
            Loading more…
          </output>
        ) : feed.stalled ? (
          <div className="relative h-full snap-start">
            <FullScreenMessage
              title={
                feed.problem?.message ?? "Shorts are unavailable right now."
              }
            >
              <button
                type="button"
                onClick={feed.retry}
                className="h-11 rounded-card bg-fg px-5 font-semibold text-bg hover:opacity-90"
              >
                Try again
              </button>
            </FullScreenMessage>
          </div>
        ) : feed.finished ? (
          <div className="relative h-full snap-start">
            <FullScreenMessage title="You've seen every short for now.">
              <Link
                href="/"
                className="h-11 rounded-card bg-raised px-5 leading-11 font-semibold hover:bg-line"
              >
                Back to Home
              </Link>
            </FullScreenMessage>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="fixed inset-x-0 top-0 bottom-[calc(74px+env(safe-area-inset-bottom))] bg-bg text-fg md:bottom-0">
      {body}

      <div className="absolute top-7 left-12 hidden items-center gap-3.5 md:flex">
        <button
          type="button"
          onClick={back}
          aria-label="Back"
          className="grid size-11 place-items-center rounded-full bg-raised hover:bg-line"
        >
          <IconChevronLeft size={22} strokeWidth={2.5} />
        </button>
        <h1 className="font-display text-[22px] font-extrabold">Shorts</h1>
      </div>
      <div
        aria-hidden="true"
        className="absolute bottom-8 left-12 hidden flex-col gap-1.5 text-[13px] text-fg-2 xl:flex"
      >
        <span>↑ ↓ or scroll to browse</span>
        <span>Space to pause · M to mute</span>
      </div>
      {items.length > 0 ? (
        <div className="absolute top-1/2 right-12 hidden -translate-y-1/2 flex-col gap-3 md:flex">
          <button
            type="button"
            aria-label="Previous short"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            className="grid size-[52px] place-items-center rounded-full bg-raised hover:bg-line disabled:opacity-40"
          >
            <IconChevronUp size={24} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            aria-label="Next short"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex >= slideCount - 1}
            className="grid size-[52px] place-items-center rounded-full bg-fg text-bg hover:opacity-90 disabled:opacity-40"
          >
            <IconChevronDown size={24} strokeWidth={2.5} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
