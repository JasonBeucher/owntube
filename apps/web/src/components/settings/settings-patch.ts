import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";

export type SettingsData = inferRouterOutputs<AppRouter>["settings"]["get"];
export type SettingsPatch = inferRouterInputs<AppRouter>["settings"]["update"];

/** Cached queries whose result depends on a setting. */
export type DependentQuery =
  | "settings.get"
  | "feed.home"
  | "trending.list"
  | "shorts.feed"
  | "taste.deck"
  | "subscriptions";

const SOURCE_DEPENDENTS: DependentQuery[] = [
  "settings.get",
  "feed.home",
  "trending.list",
];

const DEPENDENTS: Partial<Record<keyof SettingsPatch, DependentQuery[]>> = {
  trendingRegion: ["feed.home", "trending.list", "shorts.feed", "taste.deck"],
  hideRestrictedVideos: ["feed.home", "subscriptions"],
  pipedBaseUrls: SOURCE_DEPENDENTS,
  invidiousBaseUrls: SOURCE_DEPENDENTS,
  preferredPipedBaseUrl: SOURCE_DEPENDENTS,
  preferredInvidiousBaseUrl: SOURCE_DEPENDENTS,
};

/** The cached data a saved patch makes stale; playback settings are read fresh by each plan. */
export function queriesAffectedBy(patch: SettingsPatch): DependentQuery[] {
  const out = new Set<DependentQuery>();
  for (const key of Object.keys(patch) as (keyof SettingsPatch)[]) {
    if (patch[key] === undefined) continue;
    for (const query of DEPENDENTS[key] ?? []) out.add(query);
  }
  return [...out];
}

/** What the page shows while a patch is saving: defined keys replace the cached values. */
export function applySettingsPatch(
  current: SettingsData,
  patch: SettingsPatch,
): SettingsData {
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) next[key] = value;
  }
  return next as SettingsData;
}
