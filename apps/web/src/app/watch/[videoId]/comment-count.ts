import { formatCompactCount } from "@/lib/video-display";

/**
 * The count beside the comments heading: the upstream total when it gives
 * one, else the comments loaded so far ("20+" while more pages remain), or
 * nothing before the first page.
 */
export function commentCountLabel({
  total,
  loaded,
  hasMore,
}: {
  total: number | undefined;
  loaded: number;
  hasMore: boolean;
}): string | null {
  if (total !== undefined && total > 0) return formatCompactCount(total);
  if (loaded === 0) return null;
  return hasMore ? `${loaded}+` : String(loaded);
}
