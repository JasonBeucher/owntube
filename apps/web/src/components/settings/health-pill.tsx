import type { HealthTone } from "@/components/settings/source-health";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<HealthTone, string> = {
  ok: "bg-ok/15 text-ok",
  warn: "bg-warn/15 text-warn",
  bad: "bg-live/15 text-live",
  neutral: "bg-raised text-fg-2",
};

/** Instance status: a coloured dot plus words, so it never relies on colour alone. */
export function HealthPill({
  label,
  tone,
  pending = false,
  className,
}: {
  label: string;
  tone: HealthTone;
  /** A check is running: the dot pulses. */
  pending?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-bold whitespace-nowrap",
        TONE_CLASS[tone],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full bg-current",
          pending && "animate-pulse",
        )}
      />
      {label}
    </span>
  );
}
