"use client";

import { useEffect, useState } from "react";
import { IconPlay, IconReplay, IconWarning } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { isBusy } from "@/player/core/media-state";
import { sponsorLabel } from "@/player/core/sponsor";
import { captionAt } from "@/player/core/vtt";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";

/** The "Skipped · Undo" notice stays this long after an automatic skip. */
const SKIP_NOTICE_MS = 6_000;

/** Spinner while loading or buffering; big play button before the start and after the end. */
export function StatusOverlay({ engine }: { engine: PlayerEngine | null }) {
  const media = usePlayerState(engine, (s) => s.media);
  const started = usePlayerState(engine, (s) => s.currentTime > 0);
  const failure = usePlayerState(engine, (s) => s.failure);

  if (failure) {
    return (
      <div className="absolute inset-0 z-10 grid place-items-center bg-black/70 p-6 text-center text-white">
        <div className="flex max-w-sm flex-col items-center gap-3">
          <IconWarning size={32} />
          <p className="text-lg font-semibold">{failure}</p>
          <button
            type="button"
            onClick={() => engine?.retry()}
            className="h-11 rounded-card bg-white px-5 font-semibold text-black hover:opacity-90"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (isBusy(media)) {
    return (
      <output
        aria-label="Loading"
        className="pointer-events-none absolute inset-0 grid place-items-center"
      >
        <span className="size-12 animate-spin rounded-full border-4 border-white/25 border-t-white" />
      </output>
    );
  }
  const ended = media.status === "ended";
  if (ended || (media.status === "paused" && !started)) {
    // A narrow watch player has its own play button in the middle.
    return (
      <div className="pointer-events-none absolute inset-0 grid place-items-center @max-xl:hidden">
        <button
          type="button"
          aria-label={ended ? "Replay" : "Play"}
          onClick={() => engine?.play()}
          className="glass pointer-events-auto grid size-16 place-items-center rounded-full border border-white/15 text-white transition-transform hover:scale-105 [&_svg]:size-7"
        >
          {ended ? <IconReplay /> : <IconPlay />}
        </button>
      </div>
    );
  }
  return null;
}

/** Captions drawn by the player, raised above the bar while it shows. */
export function CaptionOverlay({
  engine,
  raised,
}: {
  engine: PlayerEngine | null;
  raised: boolean;
}) {
  const cues = usePlayerState(engine, (s) => s.cues);
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const text = cues.length > 0 ? captionAt(cues, currentTime) : "";
  if (!text) return null;
  return (
    <div
      aria-live="off"
      className={cn(
        "pointer-events-none absolute inset-x-4 flex justify-center transition-[bottom] duration-200",
        raised ? "bottom-[120px] sm:bottom-[150px]" : "bottom-6 sm:bottom-10",
      )}
    >
      <p className="max-w-[80%] rounded-card bg-black/75 px-3 py-1.5 text-center text-md leading-snug font-medium whitespace-pre-line text-white sm:text-lg">
        {text}
      </p>
    </div>
  );
}

/** "Skip sponsor" while a segment plays, and "Skipped · Undo" after an automatic skip. */
export function SponsorOverlay({
  engine,
  raised,
}: {
  engine: PlayerEngine | null;
  raised: boolean;
}) {
  const offer = usePlayerState(engine, (s) => s.sponsorOffer);
  const lastSkip = usePlayerState(engine, (s) => s.lastSkip);
  const [noticeVisible, setNoticeVisible] = useState(false);

  useEffect(() => {
    if (!lastSkip) {
      setNoticeVisible(false);
      return;
    }
    setNoticeVisible(true);
    const timer = window.setTimeout(() => {
      setNoticeVisible(false);
      engine?.dismissSkip();
    }, SKIP_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [lastSkip, engine]);

  const position = raised
    ? "bottom-[120px] sm:bottom-[170px]"
    : "bottom-6 sm:bottom-10";

  if (offer) {
    return (
      <button
        type="button"
        onClick={() => engine?.skipSponsor()}
        className={cn(
          "absolute right-4 z-10 inline-flex h-12 items-center gap-2.5 rounded-card bg-white px-5 font-semibold text-black shadow-float transition-[bottom] hover:opacity-90 sm:right-8",
          position,
        )}
      >
        Skip {sponsorLabel(offer.segment).toLowerCase()}
      </button>
    );
  }
  if (noticeVisible && lastSkip) {
    return (
      <output
        className={cn(
          "glass absolute right-4 z-10 inline-flex h-11 items-center gap-3 rounded-card border border-white/12 pr-2 pl-4 text-sm text-white transition-[bottom] sm:right-8",
          position,
        )}
      >
        Skipped {sponsorLabel(lastSkip.segment).toLowerCase()}
        <button
          type="button"
          onClick={() => engine?.undoSkip()}
          className="h-8 rounded-badge px-2.5 font-semibold hover:bg-white/15"
        >
          Undo
        </button>
      </output>
    );
  }
  return null;
}

/** `?playerDebug=1`: what the engine is doing, refreshed twice a second. */
export function DebugOverlay({ engine }: { engine: PlayerEngine | null }) {
  const [info, setInfo] = useState<Record<string, string | number>>({});
  useEffect(() => {
    if (!engine) return;
    const update = () => setInfo(engine.debug());
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [engine]);
  return (
    <dl className="pointer-events-none absolute top-20 left-4 z-20 grid max-w-[min(420px,80%)] grid-cols-[auto_1fr] gap-x-3 rounded-card bg-black/80 p-3 font-mono text-[11px] leading-4 text-white">
      {Object.entries(info).map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-white/60">{key}</dt>
          <dd className="truncate">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
