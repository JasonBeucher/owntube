import { VideoCardCompact } from "@/components/videos/video-card";
import { compactCardProps } from "@/components/videos/video-grid";
import type { UnifiedVideo } from "@/server/services/proxy.types";

/** Numbered "Up next" column beside the featured video (home "Guide" layout). */
export function HomeUpNext({ videos }: { videos: UnifiedVideo[] }) {
  if (videos.length === 0) return null;
  return (
    <section aria-labelledby="up-next-title" className="min-w-0">
      <h2
        id="up-next-title"
        className="flex items-center gap-2.5 font-pixel text-sm uppercase tracking-wider"
      >
        Up next
      </h2>
      <div className="ot-sky-steps mt-4 h-2 w-full" aria-hidden />
      <ol className="mt-4 flex flex-col">
        {videos.map((v, index) => (
          <li
            key={v.videoId}
            className="flex items-start gap-3 border-b border-[hsl(var(--border))] py-2 last:border-b-0"
          >
            <span
              className="w-6 shrink-0 pt-2.5 font-pixel text-sm tabular-nums text-[hsl(var(--muted-foreground))]"
              aria-hidden
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <VideoCardCompact {...compactCardProps(v)} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
