/**
 * The home billboard loops: a copy of the last slide sits before the first and
 * a copy of the first after the last, so every slide shows a neighbour on both
 * sides. Once scrolling settles on a copy, the strip jumps to the original,
 * which looks the same.
 */
export type LoopSlide<T> = {
  item: T;
  /** Index of the original among the items. */
  position: number;
  copy: boolean;
  key: string;
};

export function buildLoopTrack<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
): LoopSlide<T>[] {
  const slides = items.map((item, position) => ({
    item,
    position,
    copy: false,
    key: keyOf(item),
  }));
  const first = slides[0];
  const last = slides.at(-1);
  if (slides.length < 2 || !first || !last) return slides;
  return [
    { ...last, copy: true, key: `copy-before-${last.key}` },
    ...slides,
    { ...first, copy: true, key: `copy-after-${first.key}` },
  ];
}

/**
 * The scroll offset showing the same picture on an original slide, or null
 * when the strip already rests on one. `step` is the distance between two
 * slides and `count` the number of originals.
 */
export function loopedScrollLeft(
  scrollLeft: number,
  step: number,
  count: number,
): number | null {
  if (count < 2 || step <= 0) return null;
  if (scrollLeft < step / 2) return scrollLeft + count * step;
  if (scrollLeft > (count + 0.5) * step) return scrollLeft - count * step;
  return null;
}
