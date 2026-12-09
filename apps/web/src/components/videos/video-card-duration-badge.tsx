import { cn } from "@/lib/utils";
import {
  formatThumbnailBadge,
  type ThumbnailBadgeInput,
} from "@/lib/video-display";

type VideoCardDurationBadgeProps = ThumbnailBadgeInput & {
  className?: string;
};

/** Duration plate hung in the frame corner: dark plate in every sky, brand color when live/upcoming. */
export function VideoCardDurationBadge({
  className,
  isLive,
  isUpcoming,
  ...input
}: VideoCardDurationBadgeProps) {
  const label = formatThumbnailBadge({ ...input, isLive, isUpcoming });
  if (!label) return null;
  const onAir = isLive === true || isUpcoming === true;
  return (
    <span
      className={cn(
        "pointer-events-none absolute z-10 rounded-[var(--radius-shell)] font-semibold tabular-nums",
        onAir
          ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]"
          : "bg-[hsl(var(--plate)_/_0.88)] text-[hsl(var(--plate-foreground))]",
        className,
      )}
    >
      {label}
    </span>
  );
}
