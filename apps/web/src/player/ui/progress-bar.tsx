"use client";

import {
  type KeyboardEvent,
  type PointerEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import type { VideoChapter } from "@/lib/video-chapters";
import { formatClock, formatClockForSpeech } from "@/player/core/format";
import { sponsorMarkers } from "@/player/core/sponsor";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";
import { StoryboardFrame } from "@/player/ui/storyboard-frame";

type Segment = { start: number; end: number; title: string | null };

function chapterSegments(
  chapters: readonly VideoChapter[],
  duration: number,
): Segment[] {
  const usable = chapters
    .filter((chapter) => chapter.startSeconds < duration)
    .sort((a, b) => a.startSeconds - b.startSeconds);
  if (usable.length < 2) return [{ start: 0, end: duration, title: null }];
  return usable.map((chapter, index) => ({
    start: index === 0 ? 0 : chapter.startSeconds,
    end: usable[index + 1]?.startSeconds ?? duration,
    title: chapter.title,
  }));
}

/** Chapter title at a time, for the control bar and the hover label. */
export function chapterAt(
  chapters: readonly VideoChapter[],
  time: number,
): string | null {
  let title: string | null = null;
  for (const chapter of chapters) {
    if (chapter.startSeconds <= time) title = chapter.title;
    else break;
  }
  return title;
}

/** Width of the storyboard frame over the bar, as on YouTube. */
const FRAME_WIDTH = { bar: 172, line: 150 } as const;

/**
 * `bar` runs along the top of the watch player's controls: a thin line that
 * thickens under the pointer, the hovered chapter thicker still. `line`
 * lies on the bottom edge of the picture, on phones and in Shorts.
 */
const LOOKS = {
  bar: {
    root: "relative h-5",
    track:
      "bottom-[7px] h-[5px] scale-y-[0.6] group-hover/seek:scale-y-100 group-data-[scrubbing]/seek:scale-y-100",
    gap: 2,
    segment: "bg-white/25",
    segmentHover: "scale-y-[1.5]",
    buffered: "bg-white/35",
    hover: "bg-white/45",
    played: "bg-accent",
    thumb: "bottom-[3px] size-[13px] bg-accent",
    tip: "bottom-[calc(100%+4px)]",
  },
  line: {
    root: "pointer-events-auto absolute inset-x-0 bottom-0 h-6",
    track: "bottom-0 h-[3px]",
    gap: 2,
    segment: "bg-white/30",
    segmentHover: "",
    buffered: "bg-white/45",
    hover: "",
    played: "bg-accent",
    thumb: "-bottom-[5.5px] size-3.5 bg-accent",
    tip: "bottom-8",
  },
} as const;

/**
 * The seek bar: chapters as separate segments, buffered range, SponsorBlock
 * spans and a thumb. Dragging scrubs without seeking until release, with
 * the storyboard frame and the chapter under the pointer; the keyboard
 * moves by 5 s (arrows) or 10 % (Page keys).
 */
export function ProgressBar({
  engine,
  variant = "bar",
  thumb = "hover",
}: {
  engine: PlayerEngine | null;
  variant?: keyof typeof LOOKS;
  /** `shown` keeps the thumb up, for a touch layout whose controls are open. */
  thumb?: "hover" | "shown";
}) {
  const look = LOOKS[variant];
  const currentTime = usePlayerState(engine, (s) => s.currentTime);
  const duration = usePlayerState(engine, (s) => s.duration);
  const bufferedEnd = usePlayerState(engine, (s) => s.bufferedEnd);
  const chapters = usePlayerState(engine, (s) => s.plan?.chapters);
  const segments = usePlayerState(engine, (s) => s.segments);
  const storyboard = usePlayerState(engine, (s) => s.plan?.storyboard ?? null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [scrubTime, setScrubTime] = useState<number | null>(null);

  const known = Number.isFinite(duration) && duration > 0;
  const total = known ? duration : 1;
  const shown = scrubTime ?? currentTime;
  const parts = useMemo(
    () => chapterSegments(chapters ?? [], total),
    [chapters, total],
  );
  const markers = useMemo(
    () => sponsorMarkers(segments, known ? duration : 0),
    [segments, known, duration],
  );

  const timeAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    const fraction = Math.min(
      1,
      Math.max(0, (clientX - rect.left) / rect.width),
    );
    return fraction * total;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!engine || !known || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    engine.setScrubbing(true);
    setScrubTime(timeAt(event.clientX));
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!known) return;
    const time = timeAt(event.clientX);
    if (event.pointerType === "mouse" || scrubTime !== null) setHover(time);
    if (scrubTime !== null) setScrubTime(time);
  };
  const endScrub = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") setHover(null);
    if (!engine || scrubTime === null) return;
    engine.seek(timeAt(event.clientX));
    engine.setScrubbing(false);
    setScrubTime(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!engine || !known) return;
    const step: Record<string, number> = {
      ArrowLeft: -5,
      ArrowRight: 5,
      ArrowDown: -5,
      ArrowUp: 5,
      PageDown: -duration / 10,
      PageUp: duration / 10,
    };
    if (event.key in step) {
      event.preventDefault();
      engine.seekBy(step[event.key] ?? 0);
    } else if (event.key === "Home") {
      event.preventDefault();
      engine.seek(0);
    } else if (event.key === "End") {
      event.preventDefault();
      engine.seek(duration);
    }
  };

  const pointed = hover ?? scrubTime;
  const pointedChapter =
    pointed === null ? null : chapterAt(chapters ?? [], pointed);
  const frameWidth = FRAME_WIDTH[variant];
  const tipHalf = storyboard ? frameWidth / 2 : 56;

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={known ? Math.round(duration) : 0}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${formatClockForSpeech(shown)} of ${formatClockForSpeech(total)}`}
      data-scrubbing={scrubTime !== null ? "" : undefined}
      className={cn(
        "group/seek cursor-pointer touch-none outline-none select-none",
        look.root,
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setHover(null);
      }}
      onKeyDown={onKeyDown}
    >
      <div
        ref={trackRef}
        className={cn(
          "absolute inset-x-0 flex transition-transform duration-150 ease-out",
          "group-focus-visible/seek:outline-2 group-focus-visible/seek:outline-offset-4 group-focus-visible/seek:outline-accent",
          look.track,
        )}
        style={{ gap: parts.length > 1 ? look.gap : 0 }}
      >
        {parts.map((part) => {
          const length = part.end - part.start;
          const fill = (time: number) =>
            Math.min(1, Math.max(0, (time - part.start) / length));
          const pointedHere =
            pointed !== null && pointed >= part.start && pointed < part.end;
          return (
            <span
              key={part.start}
              className={cn(
                "relative h-full overflow-hidden transition-transform duration-150 ease-out",
                look.segment,
                pointedHere && parts.length > 1 && look.segmentHover,
              )}
              style={{ flex: `${length} 1 0` }}
            >
              <span
                className={cn("absolute inset-y-0 left-0", look.buffered)}
                style={{ width: `${fill(bufferedEnd) * 100}%` }}
              />
              {pointed !== null && look.hover ? (
                <span
                  className={cn("absolute inset-y-0 left-0", look.hover)}
                  style={{ width: `${fill(pointed) * 100}%` }}
                />
              ) : null}
              <span
                className={cn("absolute inset-y-0 left-0", look.played)}
                style={{ width: `${fill(shown) * 100}%` }}
              />
            </span>
          );
        })}
        {markers.map((marker) => (
          <span
            key={marker.uuid}
            title="SponsorBlock segment"
            className="pointer-events-none absolute inset-y-0 bg-ok"
            style={{
              left: `${marker.start * 100}%`,
              width: `${marker.width * 100}%`,
            }}
          />
        ))}
      </div>
      {known ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -translate-x-1/2 rounded-full transition-transform duration-150 ease-out",
            look.thumb,
            scrubTime === null &&
              thumb === "hover" &&
              "scale-0 group-hover/seek:scale-100 group-focus-visible/seek:scale-100",
          )}
          style={{ left: `${(shown / total) * 100}%` }}
        />
      ) : null}
      {pointed !== null ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute flex -translate-x-1/2 flex-col items-center gap-1 text-white",
            look.tip,
          )}
          style={{
            left: `clamp(${tipHalf}px, ${(pointed / total) * 100}%, calc(100% - ${tipHalf}px))`,
          }}
        >
          {storyboard ? (
            <StoryboardFrame
              storyboard={storyboard}
              time={pointed}
              width={frameWidth}
              className="mb-1 rounded-card shadow-float ring-2 ring-white/90"
            />
          ) : null}
          {pointedChapter ? (
            <span
              className="max-w-[220px] truncate text-sm font-semibold [text-shadow:0_1px_3px_rgb(var(--scrim)/0.9)]"
              style={storyboard ? { maxWidth: frameWidth + 48 } : undefined}
            >
              {pointedChapter}
            </span>
          ) : null}
          <span className="rounded-badge bg-[rgb(var(--scrim)/0.8)] px-1.5 py-0.5 text-sm font-semibold tabular-nums">
            {formatClock(pointed)}
          </span>
        </span>
      ) : null}
    </div>
  );
}
