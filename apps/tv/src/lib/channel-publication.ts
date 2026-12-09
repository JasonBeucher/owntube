import type { UnifiedVideo } from "@/lib/api";

type Publication = Pick<UnifiedVideo, "publishedAt" | "publishedText">;

/** Channel lists sometimes use this sentinel for an old featured upload. */
export function hasPlaceholderPublication(video: Publication): boolean {
  return /^(?:streamed\s+)?0\s+seconds?\s+ago$/i.test(
    video.publishedText?.trim() ?? "",
  );
}

/** Stable newest-first ordering across all loaded channel pages. */
export function sortChannelVideos(
  videos: readonly UnifiedVideo[],
): UnifiedVideo[] {
  return [...videos].sort((first, second) => {
    const liveOrder =
      Number(Boolean(second.isLive)) - Number(Boolean(first.isLive));
    if (liveOrder) return liveOrder;
    return (second.publishedAt ?? 0) - (first.publishedAt ?? 0);
  });
}

/** Resolve only ambiguous dates, with at most two detail reads per page. */
export async function resolveChannelPublicationDates(
  videos: readonly UnifiedVideo[],
  readPublication: (videoId: string) => Promise<Publication>,
): Promise<UnifiedVideo[]> {
  let remainingReads = 2;
  return Promise.all(
    videos.map(async (video) => {
      if (
        video.isLive ||
        video.isUpcoming ||
        !hasPlaceholderPublication(video)
      ) {
        return video;
      }
      const withoutPlaceholder = {
        ...video,
        publishedAt: undefined,
        publishedText: undefined,
      };
      if (remainingReads-- <= 0) return withoutPlaceholder;
      try {
        const publication = await readPublication(video.videoId);
        if (hasPlaceholderPublication(publication)) return withoutPlaceholder;
        return {
          ...withoutPlaceholder,
          publishedAt: publication.publishedAt,
          publishedText: publication.publishedText,
        };
      } catch {
        // An unavailable date must not make an old upload look newly published.
        return withoutPlaceholder;
      }
    }),
  );
}
