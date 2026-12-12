/**
 * The home billboard is an endless strip: a position that moves one step per
 * click, any number of times, and the slides around it are made on the fly,
 * slot `n` showing video `n` modulo the count. Nothing ever jumps back.
 */

/** The video a slot shows: `index` modulo `count`, never negative. */
export function wrapIndex(index: number, count: number): number {
  return ((index % count) + count) % count;
}

/** The slot showing video `target` that is closest to `position`. */
export function nearestLoopPosition(
  position: number,
  target: number,
  count: number,
): number {
  let delta = wrapIndex(target - wrapIndex(position, count), count);
  if (delta > count / 2) delta -= count;
  return position + delta;
}

/**
 * The slots to render: every video at least once around the position, plus
 * the path back to where the strip last came to rest, which it still crosses
 * while catching up with quick clicks.
 */
export function loopWindow(
  settled: number,
  position: number,
  count: number,
): { first: number; last: number } {
  if (count < 2) return { first: 0, last: 0 };
  const margin = Math.ceil(count / 2) + 1;
  return {
    first: Math.min(settled, position) - margin,
    last: Math.max(settled, position) + margin,
  };
}

/**
 * The step a horizontal swipe asks for: the next slide when moved left far
 * enough, the previous one when moved right, none for a short move.
 */
export function swipeStep(distance: number, width: number): -1 | 0 | 1 {
  if (Math.abs(distance) < Math.min(56, width * 0.12)) return 0;
  return distance < 0 ? 1 : -1;
}
