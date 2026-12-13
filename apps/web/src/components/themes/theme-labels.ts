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

export type ThemeRunKindLabel = "channels" | "videos" | "discovery";

export const RUN_KIND_LABELS: Record<ThemeRunKindLabel, string> = {
  channels: "Channel sorting",
  videos: "Video sorting",
  discovery: "Discover searches",
};

const RUN_TRIGGER_LABELS: Record<string, string> = {
  home: "Started by a Home visit",
  subscription: "Started by a new subscription",
  rebuild: "Started by Rebuild themes",
  "themes-edited": "Started by a theme edit",
  "new-themes": "Started by new themes",
  continued: "Continues the previous pass",
  daily: "Daily refresh",
};

export function describeRunTrigger(trigger: string): string {
  return RUN_TRIGGER_LABELS[trigger] ?? "Started in the background";
}

const NUMBER_FORMAT = new Intl.NumberFormat("en-US");

function count(value: number, singular: string, plural = `${singular}s`) {
  return `${NUMBER_FORMAT.format(value)} ${value === 1 ? singular : plural}`;
}

/** "Sorted 600 videos · 3 skipped · 2,794 left", per kind of pass. */
export function describeRunSummary(
  kind: ThemeRunKindLabel,
  summary: {
    sorted?: number;
    skipped?: number;
    remaining?: number;
    classified?: number;
    reclassified?: number;
    themesAdded?: number;
    searches?: number;
  },
): string {
  const parts: string[] = [];
  if (kind === "videos") {
    parts.push(`Sorted ${count(summary.sorted ?? 0, "video")}`);
    if (summary.remaining) {
      parts.push(`${NUMBER_FORMAT.format(summary.remaining)} left`);
    }
  } else if (kind === "channels") {
    if (summary.themesAdded)
      parts.push(count(summary.themesAdded, "new theme"));
    parts.push(`Sorted ${count(summary.classified ?? 0, "channel")}`);
    if (summary.reclassified) {
      parts.push(`${NUMBER_FORMAT.format(summary.reclassified)} sorted again`);
    }
  } else {
    parts.push(count(summary.searches ?? 0, "search", "searches"));
  }
  if (summary.skipped) {
    parts.push(`${NUMBER_FORMAT.format(summary.skipped)} without an answer`);
  }
  return parts.join(" · ");
}

/** "45 s", "9 min", "1 h 5 min". */
export function formatElapsed(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  if (rounded < 60) return `${rounded} s`;
  const minutes = Math.round(rounded / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "20 requests · 28 s each · 49,230 tokens", or null before any request. */
export function describeLlmUsage(usage: {
  calls: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
}): string | null {
  if (usage.calls === 0) return null;
  const tokens = usage.promptTokens + usage.completionTokens;
  return [
    count(usage.calls, "request"),
    `${formatElapsed(usage.durationMs / 1000 / usage.calls)} each`,
    tokens > 0 ? count(tokens, "token") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
