/**
 * Picking a video from Up next: one already queued later is jumped to, so it
 * never plays twice; anything else (a related video) plays right after the
 * current one, keeping the rest of the queue.
 */
export function playFromUpNext<T extends { videoId: string }>(
  playlist: T[],
  index: number,
  video: T,
): { playlist: T[]; index: number } {
  const queued = playlist.findIndex(
    (item, position) => position > index && item.videoId === video.videoId,
  );
  if (queued >= 0) return { playlist, index: queued };
  return {
    playlist: [
      ...playlist.slice(0, index + 1),
      video,
      ...playlist.slice(index + 1),
    ],
    index: index + 1,
  };
}
