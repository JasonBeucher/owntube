import { isProgressive } from "@/player/core/source-selection";
import type { SourceCandidate } from "@/server/playback/plan.types";

/** An hls.js level, reduced to what the quality menu needs. */
export type HlsLevel = { index: number; height: number; bitrate: number };

export type QualityTarget =
  /** Let hls.js adapt; or switch to the HLS candidate when on progressive. */
  | { type: "auto"; candidateId: string | null }
  | { type: "level"; level: number }
  | { type: "candidate"; candidateId: string };

export type QualityOption = {
  key: string;
  label: string;
  /** Small text next to the label: the height Auto currently plays, or HD / 4K. */
  detail: string | null;
  selected: boolean;
  target: QualityTarget;
};

export function heightBadge(height: number | null): string | null {
  if (height === null) return null;
  if (height >= 2160) return "4K";
  if (height >= 720) return "HD";
  return null;
}

function heightLabel(height: number | null, fallback: string): string {
  return height === null ? fallback : `${height}p`;
}

/**
 * Quality menu entries. On HLS: Auto plus one entry per height (the best
 * bitrate of each). On progressive: each source, with Auto switching back
 * to HLS when the video has it.
 */
export function qualityOptions(input: {
  active: SourceCandidate;
  candidates: readonly SourceCandidate[];
  hlsLevels: readonly HlsLevel[];
  /** hls.js `currentLevel` setting; -1 means automatic. */
  hlsLevel: number;
  /** Height Auto is playing right now, when known. */
  autoHeight: number | null;
}): QualityOption[] {
  if (input.active.kind === "hls") {
    const bestPerHeight = new Map<number, HlsLevel>();
    for (const level of input.hlsLevels) {
      const known = bestPerHeight.get(level.height);
      if (!known || level.bitrate > known.bitrate) {
        bestPerHeight.set(level.height, level);
      }
    }
    const levels = [...bestPerHeight.values()].sort(
      (a, b) => b.height - a.height,
    );
    return [
      {
        key: "auto",
        label: "Auto",
        detail:
          input.hlsLevel === -1 && input.autoHeight
            ? `${input.autoHeight}p`
            : null,
        selected: input.hlsLevel === -1,
        target: { type: "auto", candidateId: null },
      },
      ...levels.map((level) => ({
        key: `level-${level.index}`,
        label: `${level.height}p`,
        detail: heightBadge(level.height),
        selected: input.hlsLevel === level.index,
        target: { type: "level" as const, level: level.index },
      })),
    ];
  }

  const hls = input.candidates.find((candidate) => candidate.kind === "hls");
  const progressive = input.candidates
    .filter(isProgressive)
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
  return [
    ...(hls
      ? [
          {
            key: "auto",
            label: "Auto",
            detail: null,
            selected: false,
            target: { type: "auto" as const, candidateId: hls.id },
          },
        ]
      : []),
    ...progressive.map((candidate) => ({
      key: candidate.id,
      label: heightLabel(candidate.height, candidate.label),
      detail: heightBadge(candidate.height),
      selected: candidate.id === input.active.id,
      target: { type: "candidate" as const, candidateId: candidate.id },
    })),
  ];
}

/**
 * hls.js start level for the viewer's preferred height: the best level at
 * or below it, else the lowest. Adaptive switching continues from there;
 * -1 lets hls.js pick when the viewer wants the best available.
 */
export function hlsStartLevel(
  levels: readonly HlsLevel[],
  preferredHeight: number | null,
): number {
  if (preferredHeight === null || levels.length === 0) return -1;
  const atOrBelow = levels
    .filter((level) => level.height <= preferredHeight)
    .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
  if (atOrBelow[0]) return atOrBelow[0].index;
  const lowest = [...levels].sort(
    (a, b) => a.height - b.height || a.bitrate - b.bitrate,
  );
  return lowest[0]?.index ?? -1;
}
