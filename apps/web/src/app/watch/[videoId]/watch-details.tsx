import Link from "next/link";
import { RichText } from "@/app/watch/[videoId]/rich-text";
import { WatchActions } from "@/app/watch/[videoId]/watch-actions";
import { WatchComments } from "@/app/watch/[videoId]/watch-comments";
import { WatchRelated } from "@/app/watch/[videoId]/watch-related";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import { SubscribeButton } from "@/components/channels/subscribe-button";
import { Rail, RailItem } from "@/components/ui/rail";
import {
  formatPublishedLabel,
  formatSubscribersLabel,
  formatViews,
} from "@/lib/video-display";
import { compactRichTextParts, parseRichText } from "@/lib/watch-rich-text";
import { formatClock } from "@/player/core/format";
import { SeekLink } from "@/player/ui/seek-link";
import { StoryboardFrame } from "@/player/ui/storyboard-frame";
import type { VideoDetail } from "@/server/services/proxy.types";

/** Width of a chapter card's frame. */
const CHAPTER_FRAME_WIDTH = 224;

/**
 * The video's chapters as a row of cards; each one seeks to its start. The
 * row bleeds to the screen edges on a phone and stays within the details
 * column beside the related videos.
 */
function Chapters({ detail }: { detail: VideoDetail }) {
  const chapters = detail.chapters ?? [];
  if (chapters.length < 2) return null;
  return (
    <div className="-mx-4 sm:-mx-6 lg:mx-0">
      <Rail
        title="Chapters"
        subtitle={`${chapters.length} chapters`}
        className="lg:[&>div]:px-0 lg:[&>ul]:scroll-px-0 lg:[&>ul]:px-0"
      >
        {chapters.map((chapter, index) => (
          <RailItem key={chapter.startSeconds} className="w-[224px]">
            <SeekLink
              videoId={detail.videoId}
              seconds={chapter.startSeconds}
              className="group flex flex-col gap-2"
            >
              <span className="relative block aspect-video overflow-hidden rounded-card bg-raised">
                {detail.storyboard ? (
                  <StoryboardFrame
                    storyboard={detail.storyboard}
                    time={chapter.startSeconds}
                    width={CHAPTER_FRAME_WIDTH}
                    className="transition-transform group-hover:scale-[1.03]"
                  />
                ) : null}
                <span className="absolute bottom-2 left-2 rounded-badge bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                  {formatClock(chapter.startSeconds)}
                </span>
              </span>
              <span className="clamp-2 text-sm font-semibold">
                <span className="text-muted">{index + 1}. </span>
                {chapter.title}
              </span>
            </SeekLink>
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}

/** The channel's avatar, name and subscribers, with the subscribe button. */
function ChannelLine({
  detail,
  signedIn,
}: {
  detail: VideoDetail;
  signedIn: boolean;
}) {
  if (!detail.channelId || !detail.channelName) return null;
  const subscribers = formatSubscribersLabel(detail.channelSubscriberCount);
  return (
    <div className="flex min-w-0 items-center gap-3 md:mr-1.5">
      <Link
        href={`/channel/${detail.channelId}`}
        className="flex min-w-0 items-center gap-3 max-md:flex-1"
      >
        <ChannelAvatar
          channelId={detail.channelId}
          name={detail.channelName}
          avatarUrl={detail.channelAvatarUrl}
          className="size-9 md:size-11"
        />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-bold">{detail.channelName}</span>
          {subscribers ? (
            <span className="truncate text-sm text-muted">{subscribers}</span>
          ) : null}
        </span>
      </Link>
      {signedIn ? (
        <SubscribeButton channelId={detail.channelId} look="solid" />
      ) : null}
    </div>
  );
}

/**
 * Everything under the player: title, channel, actions, description and
 * chapters, then the comments; the related videos take a column on the
 * right of a wide screen and come before the comments on a narrow one.
 */
export function WatchDetails({
  detail,
  signedIn,
  region,
  hideRestricted,
}: {
  detail: VideoDetail;
  signedIn: boolean;
  /** Trending region of the home feed, the stand-in for related videos. */
  region: string;
  hideRestricted: boolean;
}) {
  const meta = [
    formatViews(detail.viewCount),
    formatPublishedLabel(detail.publishedText, detail.publishedAt),
  ].filter(Boolean);
  const description = detail.description?.trim()
    ? compactRichTextParts(parseRichText(detail.description))
    : [];

  return (
    <div className="gutter mx-auto grid max-w-[1440px] gap-10 pt-5 pb-10 md:pt-9 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:grid-rows-[auto_1fr]">
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
        <h1 className="font-display text-[21px] leading-tight font-extrabold tracking-[-0.01em] md:text-h1 md:leading-[1.05] md:tracking-[-0.02em]">
          {detail.title}
        </h1>
        {meta.length > 0 ? (
          <p className="text-sm text-muted md:text-md md:text-fg-2">
            {meta.join(" · ")}
          </p>
        ) : null}
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-2">
          <ChannelLine detail={detail} signedIn={signedIn} />
          <WatchActions
            signedIn={signedIn}
            video={{
              videoId: detail.videoId,
              title: detail.title,
              channelId: detail.channelId,
              channelName: detail.channelName,
              durationSeconds: detail.durationSeconds,
            }}
          />
        </div>
        {description.length > 0 ? (
          <details className="group max-w-[760px] rounded-panel bg-surface p-4">
            <summary className="cursor-pointer list-none text-md leading-relaxed text-fg-2 marker:hidden">
              <span className="clamp-2 whitespace-pre-line group-open:hidden">
                <RichText parts={description} videoId={detail.videoId} />
              </span>
              <span className="mt-1 block text-sm font-semibold text-fg group-open:hidden">
                Show more
              </span>
              <span className="hidden text-sm font-semibold text-fg group-open:block">
                Show less
              </span>
            </summary>
            <p className="mt-2 text-md leading-relaxed whitespace-pre-line text-fg-2">
              <RichText parts={description} videoId={detail.videoId} />
            </p>
          </details>
        ) : null}
        <Chapters detail={detail} />
      </div>
      <WatchRelated
        videoId={detail.videoId}
        region={region}
        signedIn={signedIn}
        hideRestricted={hideRestricted}
        className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1"
      />
      <WatchComments
        videoId={detail.videoId}
        className="min-w-0 max-w-[760px] lg:col-start-1 lg:row-start-2"
      />
    </div>
  );
}
