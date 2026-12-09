import type { UnifiedVideo } from "@/lib/api";
import { type ResumeEntry, resumeFraction } from "@/lib/resume";
import { ShortCard, VideoCard } from "@/ui/cards";
import type { Shelf } from "@/ui/shelves";

type VideoShelfOptions = {
  key: string;
  title: string;
  subtitle?: string;
  videos: (UnifiedVideo & { watched?: boolean })[];
  resume?: ReadonlyMap<string, ResumeEntry>;
  /** Draw as vertical Shorts cards. */
  shorts?: boolean;
  onPlay: (index: number) => void;
  onMenu?: (video: UnifiedVideo, index: number) => void;
  onEndReached?: () => void;
};

/** A shelf of video (or Shorts) cards — the building block of every feed. */
export function videoShelf({
  key,
  title,
  subtitle,
  videos,
  resume,
  shorts = false,
  onPlay,
  onMenu,
  onEndReached,
}: VideoShelfOptions): Shelf {
  return {
    key,
    title,
    subtitle,
    kind: shorts ? "shorts" : "videos",
    count: videos.length,
    onEndReached,
    itemKey: (index) => videos[index]?.videoId ?? String(index),
    renderItem: (index, props) => {
      const video = videos[index] as UnifiedVideo & { watched?: boolean };
      const handlers = {
        ...props,
        onPress: () => onPlay(index),
        onLongPress: onMenu ? () => onMenu(video, index) : undefined,
      };
      return shorts ? (
        <ShortCard video={video} {...handlers} />
      ) : (
        <VideoCard
          video={video}
          watched={video.watched}
          progress={resumeFraction(resume?.get(video.videoId))}
          {...handlers}
        />
      );
    },
  };
}

/** Splits a long list into consecutive shelves of `size` cards. */
export function chunkShelves(
  videos: (UnifiedVideo & { watched?: boolean })[],
  size: number,
  build: (chunk: UnifiedVideo[], offset: number) => Shelf,
): Shelf[] {
  const shelves: Shelf[] = [];
  for (let offset = 0; offset < videos.length; offset += size) {
    shelves.push(build(videos.slice(offset, offset + size), offset));
  }
  return shelves;
}
