"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  type ContinueWatchingItem,
  describeVideo,
  formatTimeLeft,
} from "@/components/home/home-rows";
import { Rail, RailItem } from "@/components/ui/rail";
import { Skeleton } from "@/components/ui/skeleton";
import {
  VideoCard,
  VideoCardSkeleton,
  VideoThumbnail,
} from "@/components/ui/video-card";
import { VideoCardMenu } from "@/components/videos/video-card-menu";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import { formatViews } from "@/lib/video-display";
import { useHoverPreview } from "@/player/react/use-hover-preview";
import { HoverPreview } from "@/player/ui/hover-preview";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import styles from "./home.module.css";

/** Card widths in a row: about four and a half 16:9 cards on a laptop. */
const LANDSCAPE_ITEM = "w-[clamp(220px,21vw,320px)]";
const PORTRAIT_ITEM = "w-[clamp(136px,12.5vw,200px)]";
const CHANNEL_ITEM = "w-[clamp(168px,14vw,220px)]";

const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g"] as const;

export function watchHref(videoId: string): string {
  return `/watch/${encodeURIComponent(videoId)}`;
}

/** A row's place while its source loads: the title and a few blank cards. */
export function RailSkeleton({
  title,
  orientation = "landscape",
}: {
  title: ReactNode;
  orientation?: "landscape" | "portrait" | "channel";
}) {
  return (
    <div aria-busy="true">
      <Rail title={title}>
        {SKELETON_KEYS.map((key) => (
          <RailItem
            key={key}
            className={
              orientation === "portrait"
                ? PORTRAIT_ITEM
                : orientation === "channel"
                  ? CHANNEL_ITEM
                  : LANDSCAPE_ITEM
            }
          >
            {orientation === "channel" ? (
              <Skeleton className="h-28" />
            ) : (
              <VideoCardSkeleton
                orientation={
                  orientation === "portrait" ? "portrait" : "landscape"
                }
              />
            )}
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}

/** What a card says under its title in each row. */
export type CardMeta = "date" | "views" | "reason";

/** A row of 16:9 video cards with their option menus. */
export function VideoRail({
  title,
  subtitle,
  seeAllHref,
  videos,
  meta = "date",
  signedIn,
  recommended = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  seeAllHref?: string;
  videos: readonly UnifiedVideo[];
  meta?: CardMeta;
  signedIn: boolean;
  /** Cards from the recommendation feed: they can be dismissed. */
  recommended?: boolean;
}) {
  return (
    <Rail title={title} subtitle={subtitle} seeAllHref={seeAllHref}>
      {videos.map((video) => (
        <RailItem key={video.videoId} className={LANDSCAPE_ITEM}>
          <FeedVideoCard
            video={video}
            meta={meta}
            signedIn={signedIn}
            recommended={recommended}
          />
        </RailItem>
      ))}
    </Rail>
  );
}

/** A long-form video card, as rows and the grid show it. */
export function FeedVideoCard({
  video,
  meta,
  signedIn,
  recommended,
}: {
  video: UnifiedVideo;
  meta: CardMeta;
  signedIn: boolean;
  recommended: boolean;
}) {
  const reason =
    meta === "reason" && video.recommendationReason
      ? formatRecommendationReason(video.recommendationReason)
      : null;
  return (
    <VideoCard
      href={watchHref(video.videoId)}
      video={video}
      meta={describeVideo(video, {
        views: meta === "views",
        date: meta !== "views",
      })}
      reason={reason}
      actions={
        signedIn ? (
          <VideoCardMenu
            recommended={recommended}
            reason={reason}
            video={{
              videoId: video.videoId,
              title: video.title,
              channelId: video.channelId,
              channelName: video.channelName,
            }}
          />
        ) : null
      }
    />
  );
}

function ResumeCard({ video }: { video: ContinueWatchingItem }) {
  const preview = useHoverPreview(video);
  return (
    <Link
      className={styles.resume}
      href={watchHref(video.videoId)}
      title={video.title}
      {...preview.handlers}
    >
      <VideoThumbnail video={video}>
        <HoverPreview engine={preview.engine} showing={preview.showing} />
        {video.progress > 0 ? (
          <span aria-hidden="true" className={styles.progress}>
            <span style={{ width: `${100 * video.progress}%` }} />
          </span>
        ) : null}
      </VideoThumbnail>
      <div>
        <h3>{video.title}</h3>
        <span>
          {video.remainingSeconds !== null
            ? formatTimeLeft(video.remainingSeconds)
            : video.channelName}
        </span>
      </div>
    </Link>
  );
}

export function ContinueWatchingRail({
  items,
}: {
  items?: readonly ContinueWatchingItem[];
}) {
  return (
    <Rail
      title="Continue watching"
      seeAllHref="/library"
      className={styles.resumeRail}
    >
      {items
        ? items.map((video) => (
            <RailItem key={video.videoId} className={styles.resumeItem}>
              <ResumeCard video={video} />
            </RailItem>
          ))
        : SKELETON_KEYS.slice(0, 3).map((key) => (
            <RailItem key={key} className={styles.resumeItem}>
              <Skeleton className="h-24" />
            </RailItem>
          ))}
    </Rail>
  );
}

/** Shorts as 9:16 cards; each opens the Shorts player on that video. */
export function ShortsRail({ videos }: { videos: readonly UnifiedVideo[] }) {
  return (
    <Rail title="Shorts" seeAllHref="/shorts">
      {videos.map((video) => (
        <RailItem key={video.videoId} className={PORTRAIT_ITEM}>
          <VideoCard
            orientation="portrait"
            href={`/shorts?v=${encodeURIComponent(video.videoId)}`}
            video={video}
            meta={formatViews(video.viewCount)}
          />
        </RailItem>
      ))}
    </Rail>
  );
}
