"use client";

import { useEffect, useState } from "react";
import { IconExternal, IconWarning } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { isBusy } from "@/player/core/media-state";
import { BOOST_RATE } from "@/player/core/press-gestures";
import { sponsorLabel } from "@/player/core/sponsor";
import { captionAt } from "@/player/core/vtt";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";
import type {
  BezelGlyph,
  PlayerFeedback,
} from "@/player/react/use-player-feedback";
import {
  GlyphArrow,
  GlyphMuted,
  GlyphPause,
  GlyphPlay,
  GlyphReplay,
  GlyphVolumeHigh,
  GlyphVolumeLow,
} from "@/player/ui/player-glyphs";

/** The "Skipped · Undo" notice stays this long after an automatic skip. */
const SKIP_NOTICE_MS = 6_000;

/**
 * Where captions and SponsorBlock buttons sit: `bar` clears the controls
 * while they show (the phone layout's time row, or the wide layout's bar).
 */
export type OverlayLift = "rest" | "bar";

const LIFT: Record<OverlayLift, string> = {
  rest: "bottom-[6%]",
  bar: "bottom-14 @xl:bottom-[84px]",
};

function Spinner() {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="size-14 animate-spin [animation-duration:900ms]"
    >
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="4"
      />
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="38 200"
      />
    </svg>
  );
}

/**
 * Spinner while loading or buffering, the failure with its ways out, and
 * the big play button before the first frame plays.
 */
export function StatusOverlay({ engine }: { engine: PlayerEngine | null }) {
  const media = usePlayerState(engine, (s) => s.media);
  const started = usePlayerState(engine, (s) => s.currentTime > 0);
  const failure = usePlayerState(engine, (s) => s.failure);
  const videoId = usePlayerState(engine, (s) => s.plan?.videoId ?? null);

  if (failure) {
    return (
      <div className="absolute inset-0 z-20 grid place-items-center bg-[rgb(var(--scrim)/0.82)] p-6 text-center text-white">
        <div className="flex max-w-sm flex-col items-center gap-3">
          <IconWarning size={30} className="text-warn" />
          <p className="text-lg font-semibold">{failure}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => engine?.retry()}
              className="h-10 rounded-full bg-inverse px-5 font-semibold text-inverse-fg hover:opacity-90"
            >
              Try again
            </button>
            {videoId ? (
              <a
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`}
                rel="noreferrer"
                target="_blank"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-white/14 px-5 font-semibold hover:bg-white/22"
              >
                Open on YouTube
                <IconExternal size={16} />
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
  if (isBusy(media)) {
    return (
      <output
        aria-label="Loading"
        className="pointer-events-none absolute inset-0 grid place-items-center text-white"
      >
        <Spinner />
      </output>
    );
  }
  const ended = media.status === "ended";
  if (ended || (media.status === "paused" && !started)) {
    // A narrow player has its own play button in the middle.
    return (
      <div className="pointer-events-none absolute inset-0 grid place-items-center @max-xl:hidden">
        <button
          type="button"
          aria-label={ended ? "Replay" : "Play"}
          onClick={() => engine?.play()}
          className="pointer-events-auto grid size-[76px] place-items-center rounded-full bg-accent text-accent-fg shadow-float transition-transform duration-150 ease-out hover:scale-105 active:scale-95"
        >
          {ended ? <GlyphReplay size={34} /> : <GlyphPlay size={36} />}
        </button>
      </div>
    );
  }
  return null;
}

/**
 * Captions drawn by the player, line by line on a dark band as on YouTube,
 * sized to the player and lifted over the controls while they show.
 */
export function CaptionOverlay({
  engine,
  lift,
}: {
  engine: PlayerEngine | null;
  lift: OverlayLift;
}) {
  const cues = usePlayerState(engine, (s) => s.cues);
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const text = cues.length > 0 ? captionAt(cues, currentTime) : "";
  if (!text) return null;
  return (
    <div
      aria-live="off"
      className={cn(
        "pointer-events-none absolute inset-x-[6%] flex justify-center transition-[bottom] duration-200 ease-out",
        LIFT[lift],
      )}
    >
      <p className="text-center text-[clamp(14px,2.5cqw,34px)] leading-[1.5] font-medium text-white">
        {text.split("\n").map((line, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: lines of one cue have no identity beyond their order.
            key={index}
            className="block"
          >
            <span className="box-decoration-clone bg-[rgb(var(--scrim)/0.78)] px-[0.45em] py-[0.08em]">
              {line}
            </span>
          </span>
        ))}
      </p>
    </div>
  );
}

/** "Skip sponsor" while a segment plays, and "Skipped · Undo" after an automatic skip. */
export function SponsorOverlay({
  engine,
  lift,
}: {
  engine: PlayerEngine | null;
  lift: OverlayLift;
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

  const place = cn(
    "absolute right-3 z-10 transition-[bottom] duration-200 ease-out sm:right-4",
    LIFT[lift],
  );

  if (offer) {
    return (
      <button
        type="button"
        onClick={() => engine?.skipSponsor()}
        className={cn(
          place,
          "inline-flex h-11 items-center gap-2.5 rounded-full bg-[rgb(var(--scrim)/0.78)] pr-4 pl-3.5 font-semibold text-white hover:bg-[rgb(var(--scrim)/0.92)] animate-fade-in",
        )}
      >
        <span aria-hidden="true" className="size-2.5 rounded-full bg-ok" />
        Skip {sponsorLabel(offer.segment).toLowerCase()}
        <GlyphArrow size={16} className="-mr-1" />
      </button>
    );
  }
  if (noticeVisible && lastSkip) {
    return (
      <output
        className={cn(
          place,
          "inline-flex h-10 items-center gap-3 rounded-full bg-[rgb(var(--scrim)/0.78)] pr-1.5 pl-4 text-sm text-white animate-fade-in",
        )}
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-ok" />
        Skipped {sponsorLabel(lastSkip.segment).toLowerCase()}
        <button
          type="button"
          onClick={() => engine?.undoSkip()}
          className="h-7 rounded-full px-3 font-semibold text-accent hover:bg-white/12"
        >
          Undo
        </button>
      </output>
    );
  }
  return null;
}

const BEZEL_GLYPHS: Record<BezelGlyph, typeof GlyphPlay> = {
  play: GlyphPlay,
  pause: GlyphPause,
  muted: GlyphMuted,
  "volume-low": GlyphVolumeLow,
  "volume-high": GlyphVolumeHigh,
};

/** The icon that swells and fades in the middle after play, pause or volume. */
export function Bezel({ bezel }: { bezel: PlayerFeedback["bezel"] }) {
  if (!bezel) return null;
  const Glyph = BEZEL_GLYPHS[bezel.glyph];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 grid place-items-center"
    >
      <span
        key={bezel.id}
        className="grid size-[68px] place-items-center rounded-full bg-[rgb(var(--scrim)/0.55)] text-white animate-bezel"
      >
        <Glyph size={32} />
      </span>
    </div>
  );
}

/** Three arrows lighting up one after another. */
function RunningArrows({
  direction,
  size,
}: {
  direction: -1 | 1;
  size: number;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex -space-x-1.5", direction < 0 && "rotate-180")}
    >
      {[0, 1, 2].map((step) => (
        <GlyphArrow
          key={step}
          size={size}
          className="animate-arrow-run"
          style={{ animationDelay: `${step * 140}ms` }}
        />
      ))}
    </span>
  );
}

/**
 * Text at the top of the picture: "2×" with running arrows while a press
 * is held, else the last volume, speed or captions change.
 */
export function TopNotice({
  notice,
  boosting,
}: {
  notice: PlayerFeedback["notice"];
  boosting: boolean;
}) {
  if (!boosting && !notice) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-11 z-20 @xl:top-[9%] flex justify-center"
    >
      {boosting ? (
        <span className="inline-flex h-8 items-center gap-2 rounded-full bg-[rgb(var(--scrim)/0.62)] pr-2.5 pl-3.5 text-sm @xl:h-9 @xl:pr-3 @xl:pl-4 @xl:text-md font-semibold text-white tabular-nums animate-fade-in">
          {BOOST_RATE}×
          <RunningArrows direction={1} size={14} />
        </span>
      ) : notice ? (
        <span
          key={notice.id}
          className="inline-block h-8 max-w-[calc(100%-32px)] truncate rounded-full bg-[rgb(var(--scrim)/0.62)] px-3.5 text-sm leading-8 @xl:h-9 @xl:px-4 @xl:text-md @xl:leading-9 font-semibold text-white tabular-nums"
        >
          {notice.text}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The jump indicator: on a phone a shaded half-moon on the side that was
 * double tapped, on a wide player a disc beside the middle.
 */
export function SeekIndicator({ seek }: { seek: PlayerFeedback["seek"] }) {
  if (!seek) return null;
  const forward = seek.direction > 0;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-y-0 z-10 flex w-[38%] items-center justify-center bg-white/20 text-white animate-fade-in [text-shadow:0_1px_3px_rgb(var(--scrim)/0.6)]",
        "@xl:inset-y-auto @xl:top-1/2 @xl:size-[118px] @xl:-translate-y-1/2 @xl:rounded-full @xl:bg-[rgb(var(--scrim)/0.5)]",
        forward
          ? "right-0 rounded-l-[50%] @xl:right-[14%]"
          : "left-0 rounded-r-[50%] @xl:left-[14%]",
      )}
    >
      <span className="flex flex-col items-center gap-1.5">
        <RunningArrows direction={seek.direction} size={16} />
        <span className="text-sm font-semibold tabular-nums">
          {seek.total} seconds
        </span>
      </span>
    </div>
  );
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
    <dl className="pointer-events-none absolute top-16 left-4 z-30 grid max-w-[min(420px,80%)] grid-cols-[auto_1fr] gap-x-3 rounded-card bg-[rgb(var(--scrim)/0.85)] p-3 font-mono text-[11px] leading-4 text-white">
      {Object.entries(info).map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-white/60">{key}</dt>
          <dd className="truncate">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
