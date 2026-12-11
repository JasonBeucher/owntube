"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
} from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { PLAYBACK_RATES } from "@/player/core/hotkeys";
import { qualityOptions } from "@/player/core/quality";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { usePlayerState } from "@/player/react/player-context";

type Page = "main" | "quality" | "speed" | "audio" | "captions";

function rateLabel(rate: number): string {
  return rate === 1 ? "Normal" : `${rate}×`;
}

/** Short summary for the settings button, "1080p · 1×" as in the design. */
export function useSettingsSummary(engine: PlayerEngine | null): string {
  const rate = usePlayerState(engine, (s) => s.rate);
  const quality = useActiveQualityLabel(engine);
  return [quality, `${rate}×`].filter(Boolean).join(" · ");
}

function useActiveQualityLabel(engine: PlayerEngine | null): string | null {
  const plan = usePlayerState(engine, (s) => s.plan);
  const candidateId = usePlayerState(engine, (s) => s.candidateId);
  const level = usePlayerState(engine, (s) => s.level);
  const levels = usePlayerState(engine, (s) => s.levels);
  const autoHeight = usePlayerState(engine, (s) => s.autoHeight);
  const candidate = plan?.candidates.find((c) => c.id === candidateId);
  if (!candidate) return null;
  if (candidate.kind !== "hls") {
    return candidate.height ? `${candidate.height}p` : candidate.label;
  }
  if (level >= 0) {
    const height = levels.find((l) => l.index === level)?.height;
    return height ? `${height}p` : null;
  }
  return autoHeight ? `Auto ${autoHeight}p` : "Auto";
}

function MenuRow({
  label,
  value,
  onSelect,
}: {
  label: string;
  value?: string | null;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className="flex min-h-11 w-full items-center gap-3 rounded-card px-3 text-left text-md hover:bg-white/10 focus-visible:bg-white/10"
      onClick={onSelect}
    >
      <span className="flex-1 font-semibold">{label}</span>
      {value ? <span className="text-sm text-white/70">{value}</span> : null}
      <IconChevronRight size={18} className="text-white/70" />
    </button>
  );
}

function Choice({
  label,
  detail,
  selected,
  onSelect,
}: {
  label: string;
  detail?: string | null;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      className="flex min-h-11 w-full items-center gap-3 rounded-card px-3 text-left text-md hover:bg-white/10 focus-visible:bg-white/10"
      onClick={onSelect}
    >
      <span className="flex size-5 items-center justify-center">
        {selected ? <IconCheck size={18} /> : null}
      </span>
      <span className="flex-1 font-semibold">{label}</span>
      {detail ? (
        <span className="rounded-badge border border-white/30 px-1.5 text-xs font-bold text-white/80">
          {detail}
        </span>
      ) : null}
    </button>
  );
}

function SubPage({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        role="menuitem"
        className="mb-1 flex min-h-11 w-full items-center gap-2 rounded-card border-b border-white/10 px-2 text-left font-bold hover:bg-white/10 focus-visible:bg-white/10"
        onClick={onBack}
      >
        <IconChevronLeft size={18} />
        {title}
      </button>
      {children}
    </>
  );
}

/**
 * Quality, speed, audio language and captions: a panel above the control
 * bar, or a bottom sheet on phones. Lives inside the player so it also works
 * in fullscreen. The buttons that open it carry `data-settings-toggle`, so
 * pressing one again toggles it instead of counting as a click outside.
 */
export function SettingsPanel({
  engine,
  onClose,
  presentation,
}: {
  engine: PlayerEngine | null;
  onClose: () => void;
  presentation: "popover" | "sheet";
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
  const qualityLabel = useActiveQualityLabel(engine);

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
    if (event.key === "Escape") {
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

  const captionLabel =
    plan?.captions.find((c) => c.id === captionsId)?.label ?? "Off";
  const audioLabel = audioTracks.find((t) => t.id === audioId)?.label;
  const canPip =
    typeof document !== "undefined" && document.pictureInPictureEnabled;

  const menu = (
    <div
      ref={ref}
      role="menu"
      aria-label="Player settings"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={
        presentation === "popover"
          ? "absolute right-3 bottom-[calc(100%+8px)] z-20 max-h-[min(420px,70dvh)] w-72 overflow-y-auto rounded-panel border border-white/12 bg-[rgb(22_26_36/0.94)] p-2 text-white shadow-float animate-rise"
          : "-mx-3 text-white"
      }
    >
      {page === "main" ? (
        <>
          <MenuRow
            label="Quality"
            value={qualityLabel}
            onSelect={() => setPage("quality")}
          />
          <MenuRow
            label="Speed"
            value={rateLabel(rate)}
            onSelect={() => setPage("speed")}
          />
          {audioTracks.length > 1 ? (
            <MenuRow
              label="Audio"
              value={audioLabel}
              onSelect={() => setPage("audio")}
            />
          ) : null}
          {plan && plan.captions.length > 0 ? (
            <MenuRow
              label="Captions"
              value={captionLabel}
              onSelect={() => setPage("captions")}
            />
          ) : null}
          {canPip ? (
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={pip}
              className="flex min-h-11 w-full items-center gap-3 rounded-card px-3 text-left text-md font-semibold hover:bg-white/10 focus-visible:bg-white/10"
              onClick={() => {
                engine?.togglePictureInPicture();
                onClose();
              }}
            >
              <span className="flex-1">Picture in picture</span>
              <span
                className={cn("text-sm", pip ? "text-white" : "text-white/70")}
              >
                {pip ? "On" : "Off"}
              </span>
            </button>
          ) : null}
        </>
      ) : null}
      {page === "quality" ? (
        <SubPage title="Quality" onBack={() => setPage("main")}>
          {options.map((option) => (
            <Choice
              key={option.key}
              label={option.label}
              detail={option.detail}
              selected={option.selected}
              onSelect={() => {
                engine?.selectQuality(option.target);
                setPage("main");
              }}
            />
          ))}
        </SubPage>
      ) : null}
      {page === "speed" ? (
        <SubPage title="Speed" onBack={() => setPage("main")}>
          {PLAYBACK_RATES.map((value) => (
            <Choice
              key={value}
              label={rateLabel(value)}
              selected={value === rate}
              onSelect={() => {
                engine?.setRate(value);
                setPage("main");
              }}
            />
          ))}
        </SubPage>
      ) : null}
      {page === "audio" ? (
        <SubPage title="Audio" onBack={() => setPage("main")}>
          {audioTracks.map((track) => (
            <Choice
              key={track.id}
              label={track.label}
              selected={track.id === audioId}
              onSelect={() => {
                engine?.selectAudio(track.id);
                setPage("main");
              }}
            />
          ))}
        </SubPage>
      ) : null}
      {page === "captions" && plan ? (
        <SubPage title="Captions" onBack={() => setPage("main")}>
          <Choice
            label="Off"
            selected={captionsId === null}
            onSelect={() => {
              engine?.selectCaptions(null);
              setPage("main");
            }}
          />
          {plan.captions.map((track) => (
            <Choice
              key={track.id}
              label={track.label}
              detail={track.autoGenerated ? "Auto" : null}
              selected={track.id === captionsId}
              onSelect={() => {
                engine?.selectCaptions(track.id);
                setPage("main");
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
