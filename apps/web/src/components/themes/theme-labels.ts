/** Words the Themes pages show for the background build. */

export type ThemeBuildPhase =
  | "taxonomy"
  | "classify"
  | "missing"
  | "reclassify";

const PHASE_LABELS: Record<ThemeBuildPhase, string> = {
  taxonomy: "Finding your themes",
  classify: "Sorting your channels",
  missing: "Looking for missing themes",
  reclassify: "Sorting the remaining channels",
};

export function describeThemeBuild(status: {
  state: "idle" | "running" | "paused";
  phase: ThemeBuildPhase | null;
  done: number;
  total: number;
}): string | null {
  if (status.state === "paused") {
    return "Your local AI didn't answer. owntube tries again in a few minutes.";
  }
  if (status.state !== "running") return null;
  if (!status.phase) return "Starting…";
  const label = PHASE_LABELS[status.phase];
  return status.total > 1
    ? `${label}: ${Math.min(status.done, status.total)} of ${status.total}`
    : `${label}…`;
}

/** Progress of the background sorting of new videos into themes. */
export function describeVideoSort(status: {
  running: boolean;
  done: number;
  total: number;
}): string | null {
  if (!status.running) return null;
  return status.total > 0
    ? `Sorting new videos: ${Math.min(status.done, status.total)} of ${status.total}`
    : "Sorting new videos…";
}

/** "12 channels", plus the ones that have it as their second theme. */
export function describeThemeChannels(
  channelCount: number,
  secondaryCount: number,
): string {
  const main = `${channelCount} channel${channelCount === 1 ? "" : "s"}`;
  return secondaryCount > 0 ? `${main} · ${secondaryCount} more in part` : main;
}
