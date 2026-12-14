/**
 * Order of the home themes: the more (and the more recently) the user watches
 * a theme's channels, the higher it comes, unless the user set an order.
 */

export const THEME_WEIGHT_HALF_LIFE_DAYS = 180;
/** Watch history is bucketed by 30-day periods before decaying. */
export const WATCH_BUCKET_SECONDS = 30 * 86_400;
/** A channel counts half for its secondary theme. */
const SECONDARY_SHARE = 0.5;

/**
 * Weight of one channel from its watch counts per 30-day bucket: each watch
 * counts 1, halved every `THEME_WEIGHT_HALF_LIFE_DAYS`.
 */
export function decayedWatchWeight(
  buckets: readonly { bucket: number; count: number }[],
  nowSec: number,
): number {
  const nowBucket = nowSec / WATCH_BUCKET_SECONDS;
  const halfLifeBuckets =
    (THEME_WEIGHT_HALF_LIFE_DAYS * 86_400) / WATCH_BUCKET_SECONDS;
  let weight = 0;
  for (const { bucket, count } of buckets) {
    const age = Math.max(0, nowBucket - (bucket + 0.5));
    weight += count * 0.5 ** (age / halfLifeBuckets);
  }
  return weight;
}

/**
 * A channel the user watches regularly: real watches worth at least this
 * much, about one a month kept up, since weights halve every 180 days. Home
 * rows show these channels first; the others only fill the places left, so
 * a fresh video from a channel watched twice last year doesn't pass ahead
 * of the favourites.
 */
export const REGULAR_CHANNEL_MIN_WEIGHT = 8;

export function isRegularChannel(channelWeight: number): boolean {
  return channelWeight >= REGULAR_CHANNEL_MIN_WEIGHT;
}

/** In a home theme row, a video counts half as much after this many hours. */
export const ROW_RECENCY_HALF_LIFE_HOURS = 48;

/**
 * Place of a video in a home theme row: its freshness, multiplied by a head
 * start that grows with the log of its channel's watch weight. A channel
 * watched a lot (weight 50) is ahead of a channel never watched by about four
 * and a half days, and of a channel watched a little (weight 5) by about a
 * day and a half: favourites come first without their old videos filling
 * the row.
 */
export function themeRowScore(
  channelWeight: number,
  publishedAt: number | undefined,
  nowSec: number,
): number {
  if (publishedAt === undefined) return 0;
  const ageHours = Math.max(0, nowSec - publishedAt) / 3600;
  const freshness = 0.5 ** (ageHours / ROW_RECENCY_HALF_LIFE_HOURS);
  return (1 + Math.log1p(Math.max(0, channelWeight))) * freshness;
}

export type ThemeAssignment = {
  channelId: string;
  themeId: number | null;
  secondaryThemeId: number | null;
};

export function themeWeights(
  assignments: readonly ThemeAssignment[],
  channelWeights: ReadonlyMap<string, number>,
): Map<number, number> {
  const weights = new Map<number, number>();
  for (const assignment of assignments) {
    const channelWeight = channelWeights.get(assignment.channelId) ?? 0;
    if (channelWeight <= 0) continue;
    if (assignment.themeId !== null) {
      weights.set(
        assignment.themeId,
        (weights.get(assignment.themeId) ?? 0) + channelWeight,
      );
    }
    if (assignment.secondaryThemeId !== null) {
      weights.set(
        assignment.secondaryThemeId,
        (weights.get(assignment.secondaryThemeId) ?? 0) +
          channelWeight * SECONDARY_SHARE,
      );
    }
  }
  return weights;
}

export type RankableTheme = {
  id: number;
  name: string;
  position: number | null;
  hiddenOnHome: boolean;
};

/** Themes with a manual position first, in that order; then by weight. */
export function rankThemes<T extends RankableTheme>(
  themes: readonly T[],
  weights: ReadonlyMap<number, number>,
): (T & { weight: number })[] {
  return themes
    .map((theme) => ({ ...theme, weight: weights.get(theme.id) ?? 0 }))
    .sort((a, b) => {
      if (a.position !== null || b.position !== null) {
        if (a.position === null) return 1;
        if (b.position === null) return -1;
        if (a.position !== b.position) return a.position - b.position;
      }
      if (a.weight !== b.weight) return b.weight - a.weight;
      return a.name.localeCompare(b.name, "fr");
    });
}

/**
 * Themes shown as home rows: not hidden, and either watched or placed by the
 * user, at most `limit`.
 */
export function pickHomeThemes<T extends RankableTheme & { weight: number }>(
  ranked: readonly T[],
  limit: number,
): T[] {
  return ranked
    .filter(
      (theme) =>
        !theme.hiddenOnHome && (theme.weight > 0 || theme.position !== null),
    )
    .slice(0, limit);
}
