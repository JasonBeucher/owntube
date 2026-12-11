import { cn } from "@/lib/utils";
import {
  storyboardSheetUrl,
  storyboardThumbAtTime,
} from "@/lib/video-scrub-frames";
import type { VideoStoryboard } from "@/server/services/proxy.types";

/**
 * One frame of the storyboard sprite sheet at `time`, `width` pixels wide.
 * Sheets are a grid `columns` frames across; scaling by width keeps a
 * shorter last sheet right.
 */
export function StoryboardFrame({
  storyboard,
  time,
  width,
  className,
}: {
  storyboard: VideoStoryboard;
  time: number;
  width: number;
  className?: string;
}) {
  const { sheetIndex, column, row } = storyboardThumbAtTime(storyboard, time);
  const height = Math.round(
    (storyboard.thumbHeight / storyboard.thumbWidth) * width,
  );
  const sheet = storyboardSheetUrl(storyboard.templateUrl, sheetIndex);
  return (
    <span
      aria-hidden="true"
      className={cn("block bg-black bg-no-repeat", className)}
      style={{
        width,
        height,
        backgroundImage: `url("${sheet}")`,
        backgroundSize: `${storyboard.columns * width}px auto`,
        backgroundPosition: `-${column * width}px -${row * height}px`,
      }}
    />
  );
}
