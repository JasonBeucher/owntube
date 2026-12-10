import Link from "next/link";
import { gradientForChannelId, initialsFromLabel } from "@/lib/channel-avatar";
import { toBrowserChannelAvatarUrl } from "@/lib/channel-avatar-proxy";
import {
  formatPublishedLabel,
  formatSubscribersLabel,
  formatViews,
} from "@/lib/video-display";
import {
  compactRichTextParts,
  parseRichText,
  type RichTextPart,
} from "@/lib/watch-rich-text";
import type { VideoDetail } from "@/server/services/proxy.types";

function RichText({
  parts,
  videoId,
}: {
  parts: RichTextPart[];
  videoId: string;
}) {
  return (
    <>
      {parts.map((part, index) => {
        const key = `${part.kind}-${index}`;
        if (part.kind === "url") {
          return (
            <a
              key={key}
              href={part.value}
              rel="noreferrer nofollow"
              target="_blank"
              className="text-reason underline-offset-2 hover:underline"
            >
              {part.label ?? part.value}
            </a>
          );
        }
        if (part.kind === "time") {
          return (
            <Link
              key={key}
              href={`/watch/${videoId}?t=${part.seconds}`}
              scroll={false}
              replace
              className="font-semibold text-reason tabular-nums hover:underline"
            >
              {part.value}
            </Link>
          );
        }
        return <span key={key}>{part.value}</span>;
      })}
    </>
  );
}

/** Title, channel and description under the player. */
export function WatchDetails({ detail }: { detail: VideoDetail }) {
  const meta = [
    formatViews(detail.viewCount),
    formatPublishedLabel(detail.publishedText, detail.publishedAt),
  ].filter(Boolean);
  const avatar = toBrowserChannelAvatarUrl(detail.channelAvatarUrl);
  const subscribers = formatSubscribersLabel(detail.channelSubscriberCount);
  const description = detail.description?.trim()
    ? compactRichTextParts(parseRichText(detail.description))
    : [];

  return (
    <div className="gutter mx-auto flex max-w-[1440px] flex-col gap-4 pt-5 pb-10 md:pt-9">
      <h1 className="font-display text-[21px] leading-tight font-extrabold tracking-[-0.01em] md:text-h1 md:leading-[1.05] md:tracking-[-0.02em]">
        {detail.title}
      </h1>
      {meta.length > 0 ? (
        <p className="text-sm text-muted md:text-md md:text-fg-2">
          {meta.join(" · ")}
        </p>
      ) : null}
      {detail.channelId && detail.channelName ? (
        <Link
          href={`/channel/${detail.channelId}`}
          className="flex w-fit items-center gap-3"
        >
          {avatar ? (
            // biome-ignore lint/performance/noImgElement: channel avatar through the app's avatar proxy.
            <img
              src={avatar}
              alt=""
              className="size-11 rounded-full bg-raised object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-11 place-items-center rounded-full font-extrabold text-white"
              style={{ background: gradientForChannelId(detail.channelId) }}
            >
              {initialsFromLabel(detail.channelName)}
            </span>
          )}
          <span className="flex flex-col">
            <span className="font-bold">{detail.channelName}</span>
            {subscribers ? (
              <span className="text-sm text-muted">{subscribers}</span>
            ) : null}
          </span>
        </Link>
      ) : null}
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
    </div>
  );
}
