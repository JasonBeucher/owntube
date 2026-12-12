"use client";

import Link from "next/link";
import { useState } from "react";
import { watchHref } from "@/components/home/home-rails";
import { VideoThumbnailImage } from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { initialsFromLabel } from "@/lib/channel-avatar";
import { toBrowserChannelAvatarUrl } from "@/lib/channel-avatar-proxy";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import {
  formatPublishedLabel,
  formatThumbnailBadge,
  formatViews,
} from "@/lib/video-display";
import { useHoverPreview } from "@/player/react/use-hover-preview";
import { HoverPreview } from "@/player/ui/hover-preview";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import styles from "./home.module.css";

export function ChannelAvatar({
  name,
  avatar,
}: {
  name: string;
  avatar?: string | null;
}) {
  const [failed, setFailed] = useState<string>();
  const url = toBrowserChannelAvatarUrl(avatar);
  return (
    <span aria-hidden="true" className={styles.avatar}>
      {url && failed !== url ? (
        // biome-ignore lint/performance/noImgElement: avatars use the upstream image resolver.
        <img alt="" src={url} loading="lazy" onError={() => setFailed(url)} />
      ) : (
        initialsFromLabel(name)
      )}
    </span>
  );
}

function Creator({ video }: { video: UnifiedVideo }) {
  if (!video.channelName) return null;
  const label = (
    <>
      <ChannelAvatar name={video.channelName} avatar={video.channelAvatarUrl} />
      <span>{video.channelName}</span>
    </>
  );
  if (!video.channelId) return <span className={styles.creator}>{label}</span>;
  return (
    <Link
      href={`/channel/${encodeURIComponent(video.channelId)}`}
      className={styles.creator}
    >
      {label}
    </Link>
  );
}

export function HomeVideo({
  video,
  signedIn,
  recommended,
  eager,
}: {
  video: UnifiedVideo;
  signedIn: boolean;
  recommended: boolean;
  eager: boolean;
}) {
  const preview = useHoverPreview(video);
  const reason = video.recommendationReason
    ? formatRecommendationReason(video.recommendationReason)
    : null;
  const stats = [
    formatViews(video.viewCount),
    formatPublishedLabel(video.publishedText, video.publishedAt),
  ]
    .filter(Boolean)
    .join(" · ");
  const badge = formatThumbnailBadge(video);
  return (
    <article
      className={`group ${styles.video}`}
      data-creator={!!video.channelName}
      data-menu={signedIn}
      {...preview.handlers}
    >
      <Link
        href={watchHref(video.videoId)}
        className={styles.videoLink}
        title={video.title}
      >
        <span className={styles.still}>
          <VideoThumbnailImage
            videoId={video.videoId}
            url={video.thumbnailUrl}
            loading={eager ? "eager" : "lazy"}
          />
          <HoverPreview engine={preview.engine} showing={preview.showing} />
          {badge ? (
            <span className={styles.badge} data-live={video.isLive}>
              {badge}
            </span>
          ) : null}
        </span>
        <h3>{video.title}</h3>
      </Link>
      <div className={styles.meta}>
        <Creator video={video} />
        {stats ? <span className={styles.stats}>{stats}</span> : null}
      </div>
      {signedIn ? (
        <div className={styles.menu}>
          <VideoCardMenu
            video={video}
            recommended={recommended}
            reason={reason}
          />
        </div>
      ) : null}
    </article>
  );
}
