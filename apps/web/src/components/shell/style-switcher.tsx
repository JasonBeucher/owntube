"use client";

import {
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useHydrated } from "@/hooks/use-hydrated";
import { useVisualThemePreference } from "@/hooks/use-visual-theme-preference";
import {
  DEFAULT_HOME_LAYOUT,
  HOME_LAYOUT_DESCRIPTIONS,
  HOME_LAYOUT_LABELS,
  HOME_LAYOUTS,
  type HomeLayout,
  isHomeLayout,
  VISUAL_THEME_DESCRIPTIONS,
  VISUAL_THEME_LABELS,
  VISUAL_THEME_SWATCHES,
  VISUAL_THEMES,
} from "@/lib/theme-appearance";
import { cn } from "@/lib/utils";
import { useThemeStore } from "@/stores/theme-store";

function SkySwatch({
  colors,
  size,
}: {
  colors: readonly string[];
  size: number;
}) {
  return (
    <span
      className="flex shrink-0 flex-col"
      style={{ width: size }}
      aria-hidden
    >
      {colors.map((color) => (
        <span key={color} style={{ background: color, height: size / 3 }} />
      ))}
    </span>
  );
}

/** Tiny wireframe of each home layout (28×20 grid). */
const LAYOUT_GLYPHS: Record<HomeLayout, ReactNode> = {
  window: (
    <>
      <rect x="1" y="3" width="9" height="2" />
      <rect x="1" y="7" width="7" height="2" />
      <rect x="1" y="11" width="5" height="3" opacity="0.6" />
      <rect x="12" y="1" width="15" height="13" opacity="0.45" />
      <rect x="1" y="16" width="26" height="3" opacity="0.3" />
    </>
  ),
  panorama: (
    <>
      <rect x="0" y="0" width="28" height="11" opacity="0.45" />
      <rect x="8" y="2" width="12" height="7" />
      <rect x="6" y="10" width="16" height="5" opacity="0.8" />
      <rect x="1" y="17" width="26" height="2" opacity="0.3" />
    </>
  ),
  backdrop: (
    <>
      <rect x="0" y="0" width="28" height="20" opacity="0.35" />
      <rect x="2" y="2" width="24" height="7" />
      <rect x="2" y="11" width="24" height="7" opacity="0.8" />
    </>
  ),
  shelves: (
    <>
      <rect x="1" y="1" width="26" height="6" opacity="0.45" />
      <rect x="1" y="9" width="7" height="4" />
      <rect x="10" y="9" width="7" height="4" />
      <rect x="19" y="9" width="9" height="4" />
      <rect x="1" y="15" width="7" height="4" opacity="0.7" />
      <rect x="10" y="15" width="7" height="4" opacity="0.7" />
      <rect x="19" y="15" width="9" height="4" opacity="0.7" />
    </>
  ),
  guide: (
    <>
      <rect x="1" y="1" width="16" height="11" opacity="0.45" />
      <rect x="1" y="14" width="12" height="2" />
      <rect x="19" y="1" width="8" height="3" />
      <rect x="19" y="6" width="8" height="3" opacity="0.8" />
      <rect x="19" y="11" width="8" height="3" opacity="0.6" />
      <rect x="19" y="16" width="8" height="3" opacity="0.4" />
    </>
  ),
  mosaic: (
    <>
      <rect x="0" y="0" width="13" height="13" />
      <rect x="15" y="0" width="6" height="6" opacity="0.7" />
      <rect x="23" y="0" width="5" height="13" opacity="0.5" />
      <rect x="15" y="8" width="6" height="5" opacity="0.8" />
      <rect x="0" y="15" width="13" height="5" opacity="0.6" />
      <rect x="15" y="15" width="13" height="5" />
    </>
  ),
  theater: (
    <>
      <rect x="0" y="0" width="28" height="14" opacity="0.4" />
      <rect x="3" y="1" width="22" height="10" />
      <rect x="3" y="12" width="22" height="2" opacity="0.8" />
      <rect x="0" y="16" width="6" height="4" opacity="0.7" />
      <rect x="7" y="16" width="6" height="4" opacity="0.7" />
      <rect x="14" y="16" width="6" height="4" opacity="0.7" />
      <rect x="21" y="16" width="7" height="4" opacity="0.7" />
    </>
  ),
  list: (
    <>
      <rect x="6" y="1" width="6" height="4" />
      <rect x="13" y="2" width="9" height="2" opacity="0.6" />
      <rect x="6" y="8" width="6" height="4" />
      <rect x="13" y="9" width="9" height="2" opacity="0.6" />
      <rect x="6" y="15" width="6" height="4" />
      <rect x="13" y="16" width="9" height="2" opacity="0.6" />
    </>
  ),
  drift: (
    <>
      <rect x="0" y="0" width="28" height="20" opacity="0.35" />
      <rect x="2" y="2" width="7" height="8" />
      <rect x="11" y="4" width="7" height="6" />
      <rect x="20" y="1" width="6" height="9" />
      <rect x="2" y="12" width="7" height="6" opacity="0.8" />
      <rect x="11" y="12" width="7" height="7" opacity="0.8" />
      <rect x="20" y="12" width="6" height="5" opacity="0.8" />
    </>
  ),
};

function OptionButton({
  active,
  onClick,
  visual,
  label,
  description,
  buttonRef,
}: {
  active: boolean;
  onClick: () => void;
  visual: ReactNode;
  label: string;
  description: string;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 px-2 py-2 text-left transition-colors",
        active ? "bg-[hsl(var(--muted))]" : "hover:bg-[hsl(var(--muted))]",
      )}
    >
      {visual}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block truncate text-xs text-[hsl(var(--muted-foreground))]">
          {description}
        </span>
      </span>
      {active ? <span className="ot-marker" aria-hidden /> : null}
    </button>
  );
}

/**
 * Floating picker to try sky variants and home layouts live. The sky follows
 * the account when signed in (same as Settings → Appearance); the home layout
 * stays on this device.
 */
export function StyleSwitcher({
  isLoggedIn,
  hidden = false,
}: {
  isLoggedIn: boolean;
  /** Immersive routes (Shorts) where the corner belongs to the page's own controls. */
  hidden?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const hydrated = useHydrated();
  const { visualTheme, setVisualTheme } = useVisualThemePreference(isLoggedIn);
  const storedHomeLayout = useThemeStore((s) => s.homeLayout);
  const setHomeLayout = useThemeStore((s) => s.setHomeLayout);
  const homeLayout =
    hydrated && isHomeLayout(storedHomeLayout)
      ? storedHomeLayout
      : DEFAULT_HOME_LAYOUT;

  useEffect(() => {
    if (!open) return;
    activeOptionRef.current?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (hidden) return null;

  return (
    // The panel follows the trigger in the DOM (Tab order) but shows above it.
    // It steps aside while the mini player occupies the same corner.
    <div
      ref={rootRef}
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col-reverse items-end gap-3 min-[901px]:right-5 min-[901px]:bottom-5 [body:has([data-watch-mini-player])_&]:hidden"
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 items-center gap-2.5 border border-[hsl(var(--foreground))] bg-[hsl(var(--card))] px-3.5 text-sm font-semibold text-[hsl(var(--card-foreground))] shadow-[4px_4px_0_hsl(var(--foreground)/0.15)] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5"
      >
        <SkySwatch colors={VISUAL_THEME_SWATCHES[visualTheme]} size={15} />
        <span className="sr-only">Sky and layout:</span>
        {VISUAL_THEME_LABELS[visualTheme]}
        <span className="text-[hsl(var(--muted-foreground))]" aria-hidden>
          ·
        </span>
        {HOME_LAYOUT_LABELS[homeLayout]}
      </button>
      {open ? (
        <div
          id={panelId}
          className="max-h-[min(40rem,calc(100dvh-8rem))] w-[min(21rem,calc(100vw-2rem))] overflow-y-auto border border-[hsl(var(--foreground))] bg-[hsl(var(--card))] p-2 text-[hsl(var(--card-foreground))] shadow-[6px_6px_0_hsl(var(--foreground)/0.15)]"
        >
          <section aria-label="Sky">
            <h2 className="px-2 pt-1 pb-2 font-pixel text-sm uppercase tracking-wider">
              Sky
            </h2>
            <ul className="flex flex-col gap-1">
              {VISUAL_THEMES.map((value) => (
                <li key={value}>
                  <OptionButton
                    active={value === visualTheme}
                    buttonRef={
                      value === visualTheme ? activeOptionRef : undefined
                    }
                    onClick={() => setVisualTheme(value)}
                    visual={
                      <SkySwatch
                        colors={VISUAL_THEME_SWATCHES[value]}
                        size={24}
                      />
                    }
                    label={VISUAL_THEME_LABELS[value]}
                    description={VISUAL_THEME_DESCRIPTIONS[value]}
                  />
                </li>
              ))}
            </ul>
          </section>
          <section
            aria-label="Home layout"
            className="mt-2 border-t border-[hsl(var(--border))] pt-2"
          >
            <h2 className="px-2 pt-1 pb-2 font-pixel text-sm uppercase tracking-wider">
              Layout
            </h2>
            <ul className="flex flex-col gap-1">
              {HOME_LAYOUTS.map((value) => (
                <li key={value}>
                  <OptionButton
                    active={value === homeLayout}
                    onClick={() => setHomeLayout(value)}
                    visual={
                      <svg
                        width="28"
                        height="20"
                        viewBox="0 0 28 20"
                        shapeRendering="crispEdges"
                        className="shrink-0 fill-[hsl(var(--primary))]"
                        aria-hidden
                      >
                        <title>{HOME_LAYOUT_LABELS[value]}</title>
                        {LAYOUT_GLYPHS[value]}
                      </svg>
                    }
                    label={HOME_LAYOUT_LABELS[value]}
                    description={HOME_LAYOUT_DESCRIPTIONS[value]}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </div>
  );
}
