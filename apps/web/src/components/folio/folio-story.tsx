"use client";
import Link from "next/link";
import { IconPlay } from "@/components/ui/icons";
import { useVideoCardActions } from "@/components/videos/use-video-card-actions";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
import {
  formatPublishedLabel,
  formatThumbnailBadge,
  formatViews,
} from "@/lib/video-display";
import {
  applyVideoThumbnailImgError,
  preferHighResVideoThumbnailUrl,
} from "@/lib/video-thumbnail-url";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import s from "./folio.module.css";

type StoryProps = {
  video: UnifiedVideo;
  variant?: "lead" | "brief" | "tile";
  signedIn: boolean;
  short?: boolean;
  progress?: number;
  remaining?: string;
};

function Save({ video }: { video: UnifiedVideo }) {
  const actions = useVideoCardActions(video, { loadState: true });
  const label = actions.saved
    ? "Remove from Watch later"
    : "Save to Watch later";
  return (
    <button
      type="button"
      className={s.save}
      title={label}
      aria-label={label}
      aria-pressed={actions.saved}
      disabled={actions.pending}
      onClick={() => void actions.toggleWatchLater()}
    >
      <span aria-hidden="true">{actions.saved ? "✓" : "+"}</span>{" "}
      {actions.saved ? "Saved" : "Watch later"}
    </button>
  );
}

export function Story({
  video,
  variant = "tile",
  signedIn,
  short = false,
  progress,
  remaining,
}: StoryProps) {
  const href = short
    ? `/shorts?v=${encodeURIComponent(video.videoId)}`
    : `/watch/${encodeURIComponent(video.videoId)}`;
  const src = toBrowserUpstreamImageUrl(
    preferHighResVideoThumbnailUrl(video.thumbnailUrl, video.videoId),
  );
  const badge = formatThumbnailBadge(video);
  const stats =
    remaining ||
    [
      formatViews(video.viewCount),
      formatPublishedLabel(video.publishedText, video.publishedAt),
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <article className={s.story} data-type={variant}>
      <Link href={href} className={s.photo} aria-label={`Watch ${video.title}`}>
        {src ? (
          // biome-ignore lint/performance/noImgElement: upstream thumbnails use tiered fallback URLs.
          <img
            src={src}
            alt=""
            loading={variant === "lead" ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={variant === "lead" ? "high" : undefined}
            onError={(e) => applyVideoThumbnailImgError(e.currentTarget)}
          />
        ) : null}
        {variant === "lead" ? (
          <span className={s.play}>
            <IconPlay size={16} />
            Watch video
          </span>
        ) : null}
        {badge ? <span className={s.duration}>{badge}</span> : null}
        {progress !== undefined ? (
          <span className={s.track}>
            <i style={{ width: `${progress * 100}%` }} />
          </span>
        ) : null}
      </Link>
      <div className={s.caption}>
        <h3>
          <Link href={href}>{video.title}</Link>
        </h3>
        <div className={s.source}>
          {video.channelId && video.channelName ? (
            <Link href={`/channel/${encodeURIComponent(video.channelId)}`}>
              {video.channelName}
            </Link>
          ) : (
            video.channelName
          )}
          {stats ? <small>{stats}</small> : null}
        </div>
        {signedIn && !short ? <Save video={video} /> : null}
      </div>
    </article>
  );
}
