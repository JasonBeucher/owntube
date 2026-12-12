"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { PLAYBACK_RATES } from "@/player/core/hotkeys";
import { BOOST_RATE } from "@/player/core/press-gestures";
import { heightBadge, qualityOptions } from "@/player/core/quality";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";
import {
  GlyphAudioTrack,
  GlyphBack,
  GlyphCaptions,
  GlyphCheck,
  GlyphChevronRight,
  GlyphPictureInPicture,
  GlyphQuality,
  GlyphSpeed,
} from "@/player/ui/player-glyphs";

type Page = "main" | "quality" | "speed" | "audio" | "captions";
type Presentation = "popover" | "sheet";

function rateLabel(rate: number): string {
  return rate === 1 ? "Normal" : `${rate}×`;
}

/** Height of the stream playing now, whatever picked it. */
export function useActiveHeight(engine: PlayerEngine | null): number | null {
  const plan = usePlayerState(engine, (s) => s.plan);
  const candidateId = usePlayerState(engine, (s) => s.candidateId);
  const level = usePlayerState(engine, (s) => s.level);
  const levels = usePlayerState(engine, (s) => s.levels);
  const autoHeight = usePlayerState(engine, (s) => s.autoHeight);
  const candidate = plan?.candidates.find((c) => c.id === candidateId);
  if (!candidate) return null;
  if (candidate.kind !== "hls") return candidate.height ?? null;
  if (level >= 0) return levels.find((l) => l.index === level)?.height ?? null;
  return autoHeight;
}

/** "Auto · 1080p", "720p": the quality row's value. */
function useQualityLabel(engine: PlayerEngine | null): string | null {
  const plan = usePlayerState(engine, (s) => s.plan);
  const candidateId = usePlayerState(engine, (s) => s.candidateId);
  const level = usePlayerState(engine, (s) => s.level);
  const height = useActiveHeight(engine);
  const candidate = plan?.candidates.find((c) => c.id === candidateId);
  if (!candidate) return null;
  if (candidate.kind === "hls") {
    if (level < 0) return height ? `Auto · ${height}p` : "Auto";
    return height ? `${height}p` : null;
  }
  return height ? `${height}p` : candidate.label;
}

/** HD or 4K, for the badge on the settings button. */
export function useQualityBadge(engine: PlayerEngine | null): string | null {
  return heightBadge(useActiveHeight(engine));
}

const ROW =
  "flex w-full items-center gap-4 text-left outline-none hover:bg-white/10 focus-visible:bg-white/12";

/** Rows line up with the sheet's title on phones. */
function rowHeight(presentation: Presentation) {
  return presentation === "popover" ? "min-h-10 px-4" : "min-h-12 px-5";
}

function MenuRow({
  icon,
  label,
  value,
  presentation,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  value?: ReactNode;
  presentation: Presentation;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      className={cn(ROW, rowHeight(presentation))}
      onClick={onSelect}
    >
      <span className="text-white [&_svg]:size-[22px]">{icon}</span>
      <span className="mr-auto shrink-0 font-medium whitespace-nowrap">
        {label}
      </span>
      {value ? (
        <span className="min-w-0 truncate text-sm text-white/70 tabular-nums">
          {value}
        </span>
      ) : null}
      <GlyphChevronRight size={18} className="-mr-1 text-white/60" />
    </button>
  );
}

function Choice({
  label,
  detail,
  selected,
  presentation,
  onSelect,
}: {
  label: string;
  detail?: string | null;
  selected: boolean;
  presentation: Presentation;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      className={cn(ROW, rowHeight(presentation), selected && "font-semibold")}
      onClick={onSelect}
    >
      <span className="flex w-[22px] justify-center text-accent">
        {selected ? <GlyphCheck size={20} /> : null}
      </span>
      <span className="flex-1">{label}</span>
      {detail ? <QualityTag>{detail}</QualityTag> : null}
    </button>
  );
}

/** The small HD / 4K / Auto tag next to a quality. */
function QualityTag({ children }: { children: ReactNode }) {
  return (
    <span className="ml-1.5 inline-block rounded-[3px] bg-white/14 px-1 align-[1px] text-[11px] leading-4 font-bold tracking-wide text-white/85">
      {children}
    </span>
  );
}

function SubPage({
  title,
  presentation,
  onBack,
  children,
  footnote,
}: {
  title: string;
  presentation: Presentation;
  onBack: () => void;
  children: ReactNode;
  footnote?: string;
}) {
  return (
    <>
      <button
        type="button"
        role="menuitem"
        className={cn(
          ROW,
          rowHeight(presentation),
          "mb-1 gap-3 border-b border-white/14 pb-0.5 font-semibold",
        )}
        onClick={onBack}
      >
        <GlyphBack size={20} className="-ml-0.5" />
        {title}
      </button>
      {children}
      {footnote ? (
        <p
          className={cn(
            "mt-1 border-t border-white/14 pt-2.5 pb-1 text-xs text-white/60",
            presentation === "popover" ? "px-4" : "px-5",
          )}
        >
          {footnote}
        </p>
      ) : null}
    </>
  );
}

/**
 * Quality, speed, audio language, captions and picture in picture, as a
 * menu over the controls or a bottom sheet on phones. Lives inside the
 * player so it also works in fullscreen. The buttons that open it carry
 * `data-settings-toggle`, so pressing one again toggles it instead of
 * counting as a click outside.
 */
export function SettingsPanel({
  engine,
  onClose,
  presentation,
}: {
  engine: PlayerEngine | null;
  onClose: () => void;
  presentation: Presentation;
}) {
  const [page, setPage] = useState<Page>("main");
  const ref = useRef<HTMLDivElement>(null);
  const plan = usePlayerState(engine, (s) => s.plan);
  const candidateId = usePlayerState(engine, (s) => s.candidateId);
  const levels = usePlayerState(engine, (s) => s.levels);
  const level = usePlayerState(engine, (s) => s.level);
  const autoHeight = usePlayerState(engine, (s) => s.autoHeight);
  const rate = usePlayerState(engine, (s) => s.rate);
  const audioTracks = usePlayerState(engine, (s) => s.audioTracks);
  const audioId = usePlayerState(engine, (s) => s.audioId);
  const captionsId = usePlayerState(engine, (s) => s.captionsId);
  const pip = usePlayerState(engine, (s) => s.pictureInPicture);
  const qualityLabel = useQualityLabel(engine);
  const qualityBadge = useQualityBadge(engine);

  const active = plan?.candidates.find((c) => c.id === candidateId) ?? null;
  const options = useMemo(
    () =>
      active && plan
        ? qualityOptions({
            active,
            candidates: plan.candidates,
            hlsLevels: levels,
            hlsLevel: level,
            autoHeight,
          })
        : [],
    [active, plan, levels, level, autoHeight],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: each page change moves focus to that page's first item.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[role^='menuitem']")?.focus();
  }, [page]);

  // The sheet closes on its own backdrop.
  useEffect(() => {
    if (presentation === "sheet") return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Element;
      if (ref.current?.contains(target)) return;
      if (target.closest?.("[data-settings-toggle]")) return;
      onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [onClose, presentation]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === "Escape" ||
      (event.key === "ArrowLeft" && page !== "main")
    ) {
      // Also keeps the sheet open when Escape only leaves a sub-page.
      event.preventDefault();
      event.stopPropagation();
      if (page === "main") onClose();
      else setPage("main");
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [
      ...(ref.current?.querySelectorAll<HTMLElement>("[role^='menuitem']") ??
        []),
    ];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? index + 1 : index - 1;
    items[(next + items.length) % items.length]?.focus();
  };

  const captionTrack = plan?.captions.find((c) => c.id === captionsId);
  const captionLabel = captionTrack
    ? `${captionTrack.label}${captionTrack.autoGenerated ? " (auto)" : ""}`
    : "Off";
  const audioLabel = audioTracks.find((t) => t.id === audioId)?.label;
  const canPip =
    typeof document !== "undefined" && document.pictureInPictureEnabled;
  const back = () => setPage("main");

  const menu = (
    <div
      ref={ref}
      role="menu"
      aria-label="Player settings"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={
        presentation === "popover"
          ? "absolute right-3 bottom-[68px] z-30 max-h-[calc(100%-84px)] w-[320px] overflow-y-auto overscroll-contain rounded-panel bg-[rgb(var(--scrim)/0.9)] py-2 text-md text-white shadow-float animate-rise sm:right-4"
          : "-mx-5 text-md text-white"
      }
    >
      {page === "main" ? (
        <>
          {plan && plan.captions.length > 0 ? (
            <MenuRow
              icon={<GlyphCaptions />}
              label="Captions"
              value={captionLabel}
              presentation={presentation}
              onSelect={() => setPage("captions")}
            />
          ) : null}
          <MenuRow
            icon={<GlyphSpeed />}
            label="Playback speed"
            value={rateLabel(rate)}
            presentation={presentation}
            onSelect={() => setPage("speed")}
          />
          <MenuRow
            icon={<GlyphQuality />}
            label="Quality"
            value={
              <>
                {qualityLabel}
                {qualityBadge ? <QualityTag>{qualityBadge}</QualityTag> : null}
              </>
            }
            presentation={presentation}
            onSelect={() => setPage("quality")}
          />
          {audioTracks.length > 1 ? (
            <MenuRow
              icon={<GlyphAudioTrack />}
              label="Audio track"
              value={audioLabel}
              presentation={presentation}
              onSelect={() => setPage("audio")}
            />
          ) : null}
          {canPip ? (
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={pip}
              className={cn(ROW, rowHeight(presentation))}
              onClick={() => {
                engine?.togglePictureInPicture();
                onClose();
              }}
            >
              <GlyphPictureInPicture size={22} />
              <span className="flex-1 font-medium">Picture in picture</span>
              <span
                aria-hidden="true"
                className={cn(
                  "relative h-[18px] w-8 rounded-full transition-colors",
                  pip ? "bg-accent" : "bg-white/30",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 left-0.5 size-[14px] rounded-full bg-white transition-transform",
                    pip && "translate-x-[14px]",
                  )}
                />
              </span>
            </button>
          ) : null}
        </>
      ) : null}
      {page === "quality" ? (
        <SubPage title="Quality" presentation={presentation} onBack={back}>
          {options.map((option) => (
            <Choice
              key={option.key}
              label={option.label}
              detail={option.detail}
              selected={option.selected}
              presentation={presentation}
              onSelect={() => {
                engine?.selectQuality(option.target);
                back();
              }}
            />
          ))}
        </SubPage>
      ) : null}
      {page === "speed" ? (
        <SubPage
          title="Playback speed"
          presentation={presentation}
          onBack={back}
          footnote={`Hold the video to play at ${BOOST_RATE}×.`}
        >
          {PLAYBACK_RATES.map((value) => (
            <Choice
              key={value}
              label={rateLabel(value)}
              selected={value === rate}
              presentation={presentation}
              onSelect={() => {
                engine?.setRate(value);
                back();
              }}
            />
          ))}
        </SubPage>
      ) : null}
      {page === "audio" ? (
        <SubPage title="Audio track" presentation={presentation} onBack={back}>
          {audioTracks.map((track) => (
            <Choice
              key={track.id}
              label={track.label}
              selected={track.id === audioId}
              presentation={presentation}
              onSelect={() => {
                engine?.selectAudio(track.id);
                back();
              }}
            />
          ))}
        </SubPage>
      ) : null}
      {page === "captions" && plan ? (
        <SubPage title="Captions" presentation={presentation} onBack={back}>
          <Choice
            label="Off"
            selected={captionsId === null}
            presentation={presentation}
            onSelect={() => {
              engine?.selectCaptions(null);
              back();
            }}
          />
          {plan.captions.map((track) => (
            <Choice
              key={track.id}
              label={track.label}
              detail={track.autoGenerated ? "Auto" : null}
              selected={track.id === captionsId}
              presentation={presentation}
              onSelect={() => {
                engine?.selectCaptions(track.id);
                back();
              }}
            />
          ))}
        </SubPage>
      ) : null}
    </div>
  );
  if (presentation === "popover") return menu;
  return (
    <Sheet open onClose={onClose} title="Settings">
      {menu}
    </Sheet>
  );
}
