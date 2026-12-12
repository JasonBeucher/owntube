"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
} from "@/components/ui/icons";
import { useVideoCardActions } from "@/components/videos/use-video-card-actions";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
import { formatThumbnailBadge, formatViews } from "@/lib/video-display";
import {
  applyVideoThumbnailImgError,
  preferHighResVideoThumbnailUrl,
  preferShortVideoThumbnailUrl,
} from "@/lib/video-thumbnail-url";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import s from "./cinema.module.css";

function Artwork({
  video,
  priority,
  short,
}: {
  video: UnifiedVideo;
  priority?: boolean;
  short?: boolean;
}) {
  const source = (
    short ? preferShortVideoThumbnailUrl : preferHighResVideoThumbnailUrl
  )(video.thumbnailUrl, video.videoId);
  const src = toBrowserUpstreamImageUrl(source);
  if (!src) return null;
  return (
    // biome-ignore lint/performance/noImgElement: remote thumbnails have tiered fallbacks.
    <img
      alt=""
      src={src}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      data-thumbnail-variant={short ? "short" : undefined}
      onError={(e) => applyVideoThumbnailImgError(e.currentTarget)}
    />
  );
}
function watch(video: UnifiedVideo, short = false) {
  return short
    ? `/shorts?v=${encodeURIComponent(video.videoId)}`
    : `/watch/${encodeURIComponent(video.videoId)}`;
}
function Save({ video }: { video: UnifiedVideo }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "150px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const actions = useVideoCardActions(video, { loadState: visible });
  const label = actions.saved
    ? "Remove from Watch later"
    : "Save to Watch later";
  return (
    <button
      type="button"
      ref={ref}
      className={s.save}
      title={label}
      aria-label={label}
      aria-pressed={actions.saved}
      disabled={actions.pending}
      onClick={() => void actions.toggleWatchLater()}
    >
      {actions.saved ? <IconCheck size={17} /> : <IconPlus size={17} />}
    </button>
  );
}

export function Marquee({
  videos,
  signedIn,
  label,
}: {
  videos: UnifiedVideo[];
  signedIn: boolean;
  label: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  function navigate(index: number) {
    const el = rail.current;
    if (!el) return;
    const first = el.children[0] as HTMLElement,
      target = el.children[
        (index + videos.length) % videos.length
      ] as HTMLElement;
    if (target) el.scrollTo({ left: target.offsetLeft - first.offsetLeft });
  }
  function measure() {
    const el = rail.current;
    if (!el || el.children.length < 2) return;
    const stride =
      (el.children[1] as HTMLElement).offsetLeft -
      (el.children[0] as HTMLElement).offsetLeft;
    setActive(
      Math.min(
        videos.length - 1,
        Math.max(0, Math.round(el.scrollLeft / stride)),
      ),
    );
  }
  return (
    <section className={s.marquee} aria-label={label}>
      <div ref={rail} className={s.filmstrip} onScroll={measure}>
        {videos.map((video, i) => (
          <article
            key={video.videoId}
            className={s.feature}
            aria-label={video.title}
          >
            <Link
              prefetch={false}
              className={s.featureLink}
              href={watch(video)}
              aria-label={video.title}
              tabIndex={active === i ? 0 : -1}
            >
              <Artwork video={video} priority={i === 0} />
              <div className={s.heroCopy}>
                <p className={s.byline}>
                  {[
                    video.channelName,
                    formatThumbnailBadge(video),
                    formatViews(video.viewCount),
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                </p>
                <h2>{video.title}</h2>
              </div>
            </Link>
            {signedIn && i === active ? <Save video={video} /> : null}
          </article>
        ))}
      </div>
      {videos.length > 1 ? (
        <>
          <button
            className={s.prev}
            type="button"
            aria-label="Previous featured video"
            onClick={() => navigate(active - 1)}
          >
            <IconChevronLeft />
          </button>
          <button
            className={s.next}
            type="button"
            aria-label="Next featured video"
            onClick={() => navigate(active + 1)}
          >
            <IconChevronRight />
          </button>
          <div className={s.dots}>
            {videos.map((video, i) => (
              <button
                key={video.videoId}
                type="button"
                aria-label={`Feature ${i + 1}: ${video.title}`}
                aria-pressed={active === i}
                onClick={() => navigate(i)}
              >
                <i />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

type CardVideo = UnifiedVideo & { progress?: number };
export function VideoTile({
  video,
  short = false,
  signedIn = false,
}: {
  video: CardVideo;
  short?: boolean;
  signedIn?: boolean;
}) {
  const badge = formatThumbnailBadge(video);
  return (
    <article className={s.tile}>
      <Link prefetch={false} href={watch(video, short)} className={s.tileLink}>
        <div className={s.frame}>
          <Artwork video={video} short={short} />
          {badge ? <span className={s.duration}>{badge}</span> : null}
          {video.progress !== undefined ? (
            <span className={s.progress}>
              <i style={{ width: `${video.progress * 100}%` }} />
            </span>
          ) : null}
        </div>
        <h3>{video.title}</h3>
      </Link>
      <div className={s.details}>
        {video.channelId && video.channelName ? (
          <Link
            prefetch={false}
            href={`/channel/${encodeURIComponent(video.channelId)}`}
          >
            {video.channelName}
          </Link>
        ) : (
          video.channelName
        )}
      </div>
      {signedIn && !short ? <Save video={video} /> : null}
    </article>
  );
}

export function Shelf({
  title,
  videos,
  short,
  wide,
  signedIn,
}: {
  title: string;
  videos: CardVideo[];
  short?: boolean;
  wide?: boolean;
  signedIn: boolean;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const el = rail.current;
    if (!el || !videos.length) return;
    function update() {
      if (el)
        setEdges({
          start: el.scrollLeft < 2,
          end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
        });
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    update();
    el.addEventListener("scroll", update);
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [videos.length]);
  function move(dir: number) {
    const el = rail.current;
    if (!el) return;
    if (el.children.length >= 2) {
      const first = el.children[0] as HTMLElement;
      const second = el.children[1] as HTMLElement;
      const stride = second.offsetLeft - first.offsetLeft;
      if (stride > 0 && stride >= el.clientWidth * 0.85) {
        el.scrollTo({
          left: (Math.round(el.scrollLeft / stride) + dir) * stride,
        });
        return;
      }
    }
    el.scrollBy({ left: dir * el.clientWidth * 0.86 });
  }
  if (!videos.length) return null;
  return (
    <section
      className={s.shelf}
      data-format={short ? "portrait" : wide ? "wide" : "poster"}
      aria-label={title}
    >
      <div className={s.rowHeader}>
        <h2>{title}</h2>
        {!edges.start || !edges.end ? (
          <div>
            <button
              type="button"
              aria-label={`Scroll ${title} left`}
              disabled={edges.start}
              onClick={() => move(-1)}
            >
              <IconChevronLeft size={17} />
            </button>
            <button
              type="button"
              aria-label={`Scroll ${title} right`}
              disabled={edges.end}
              onClick={() => move(1)}
            >
              <IconChevronRight size={17} />
            </button>
          </div>
        ) : null}
      </div>
      <div className={s.shelfTrack} ref={rail}>
        {videos.map((video) => (
          <VideoTile
            key={video.videoId}
            video={video}
            short={short}
            signedIn={signedIn}
          />
        ))}
      </div>
    </section>
  );
}
