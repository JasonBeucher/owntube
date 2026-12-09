/**
 * Minimal WebVTT reader for the caption overlay. expo-video 2.0 can't side-load
 * subtitle tracks, and only HLS carries embedded ones, so captions from
 * `VideoDetail.captions` are fetched and drawn by the player itself — that way
 * every stream kind (HLS, muxed, split) gets them.
 */
export type Cue = { start: number; end: number; text: string };

const TIMING =
  /^((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})/;

function toSeconds(stamp: string): number {
  const parts = stamp.replace(",", ".").split(":").map(Number);
  return parts.reduce((total, part) => total * 60 + part, 0);
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(
      /&(amp|lt|gt|quot|#39|nbsp);/g,
      (entity) => ENTITIES[entity] ?? entity,
    )
    .trim();
}

export function parseVtt(source: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = source.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split("\n");
    const timingIndex = lines.findIndex((line) => TIMING.test(line));
    if (timingIndex < 0) continue;
    const match = TIMING.exec(lines[timingIndex] ?? "");
    if (!match?.[1] || !match[2]) continue;
    const text = lines
      .slice(timingIndex + 1)
      .map(cleanText)
      .filter(Boolean)
      .join("\n");
    if (!text) continue;
    cues.push({ start: toSeconds(match[1]), end: toSeconds(match[2]), text });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/**
 * Text visible at `time`. YouTube's auto-generated tracks roll up: each cue
 * repeats the previous line, so duplicate lines across overlapping cues are
 * dropped and at most the last two lines are kept.
 */
export function captionAt(cues: Cue[], time: number): string {
  const lines: string[] = [];
  for (const cue of cues) {
    if (cue.start > time) break;
    if (time >= cue.end) continue;
    for (const line of cue.text.split("\n")) {
      if (!lines.includes(line)) lines.push(line);
    }
  }
  return lines.slice(-2).join("\n");
}
