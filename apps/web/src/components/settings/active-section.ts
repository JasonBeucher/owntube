export type SectionPosition = {
  id: string;
  /** Top edge relative to the viewport, in px. */
  top: number;
};

/**
 * The section the nav marks as current: the last one whose top has passed
 * the line under the sticky header. At the very bottom of the page the last
 * section wins, since a short final section can never reach that line.
 */
export function activeSectionId(
  sections: readonly SectionPosition[],
  line: number,
  atBottom: boolean,
): string | null {
  if (sections.length === 0) return null;
  if (atBottom) return sections[sections.length - 1]?.id ?? null;
  let active = sections[0]?.id ?? null;
  for (const section of sections) {
    if (section.top <= line) active = section.id;
    else break;
  }
  return active;
}
