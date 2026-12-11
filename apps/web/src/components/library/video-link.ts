const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;

const LINK_PATTERNS = [
  /[?&]v=([a-zA-Z0-9_-]{11})(?![a-zA-Z0-9_-])/,
  /youtu\.be\/([a-zA-Z0-9_-]{11})(?![a-zA-Z0-9_-])/,
  /\/(?:shorts|live|embed|watch)\/([a-zA-Z0-9_-]{11})(?![a-zA-Z0-9_-])/,
];

/**
 * The video id in what a viewer pasted: a bare id, or a YouTube watch,
 * youtu.be, Shorts or live link, or an owntube `/watch/` link. Null when it
 * is none of these.
 */
export function parseVideoLink(input: string): string | null {
  const raw = input.trim();
  if (VIDEO_ID.test(raw)) return raw;
  for (const pattern of LINK_PATTERNS) {
    const id = pattern.exec(raw)?.[1];
    if (id) return id;
  }
  return null;
}
