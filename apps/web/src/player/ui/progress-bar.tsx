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

/** Space between chapter segments, as in the design. */
const CHAPTER_GAP_PX = 4;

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

/** Width of the storyboard frame shown over the seek bar. */
const THUMB_WIDTH = 176;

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

/**
 * The seek bar: chapters as separate segments, buffered range, SponsorBlock
 * spans and a thumb. Dragging scrubs without seeking until release; the
 * keyboard moves by 5 s (arrows) or 10 % (Page keys).
 */
export function ProgressBar({ engine }: { engine: PlayerEngine | null }) {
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
    setHover(time);
    if (scrubTime !== null) setScrubTime(time);
  };
  const endScrub = (event: PointerEvent<HTMLDivElement>) => {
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

  const hoverLabel =
    hover === null
      ? null
      : [formatClock(hover), chapterAt(chapters ?? [], hover)]
          .filter(Boolean)
          .join(" · ");

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={known ? Math.round(duration) : 0}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${formatClockForSpeech(shown)} of ${formatClockForSpeech(total)}`}
      className="group/seek relative h-[18px] cursor-pointer touch-none select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKeyDown}
    >
      <div
        ref={trackRef}
        className="absolute inset-x-0 top-[7px] flex h-1 transition-[height,top] group-hover/seek:top-[6px] group-hover/seek:h-1.5"
        style={{ gap: parts.length > 1 ? CHAPTER_GAP_PX : 0 }}
      >
        {parts.map((part) => {
          const length = part.end - part.start;
          const played = Math.min(
            1,
            Math.max(0, (shown - part.start) / length),
          );
          const buffered = Math.min(
            1,
            Math.max(0, (bufferedEnd - part.start) / length),
          );
          return (
            <span
              key={part.start}
              className="relative h-full overflow-hidden rounded-full bg-white/25"
              style={{ flex: `${length} 1 0` }}
            >
              <span
                className="absolute inset-y-0 left-0 bg-white/35"
                style={{ width: `${buffered * 100}%` }}
              />
              <span
                className="absolute inset-y-0 left-0 bg-white"
                style={{ width: `${played * 100}%` }}
              />
            </span>
          );
        })}
      </div>
      {markers.map((marker) => (
        <span
          key={marker.uuid}
          title="SponsorBlock segment"
          className="pointer-events-none absolute top-[7px] h-1 bg-ok group-hover/seek:top-[6px] group-hover/seek:h-1.5"
          style={{
            left: `${marker.start * 100}%`,
            width: `${marker.width * 100}%`,
          }}
        />
      ))}
      {known ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-[1px] size-4 -translate-x-1/2 rounded-full bg-white shadow-float transition-transform",
            scrubTime === null &&
              "scale-0 group-hover/seek:scale-100 group-focus-visible/seek:scale-100",
          )}
          style={{ left: `${(shown / total) * 100}%` }}
        />
      ) : null}
      {hoverLabel && hover !== null ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-6 flex -translate-x-1/2 flex-col items-center gap-1.5"
          style={{
            left: storyboard
              ? `clamp(${THUMB_WIDTH / 2}px, ${(hover / total) * 100}%, calc(100% - ${THUMB_WIDTH / 2}px))`
              : `clamp(48px, ${(hover / total) * 100}%, calc(100% - 48px))`,
          }}
        >
          {storyboard ? (
            <StoryboardFrame
              storyboard={storyboard}
              time={hover}
              width={THUMB_WIDTH}
              className="rounded-card border-2 border-white/90 shadow-float"
            />
          ) : null}
          <span className="whitespace-nowrap rounded-badge bg-black/80 px-2 py-1 text-xs font-semibold text-white tabular-nums">
            {hoverLabel}
          </span>
        </span>
      ) : null}
    </div>
  );
}
