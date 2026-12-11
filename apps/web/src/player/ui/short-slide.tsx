"use client";

import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect } from "react";
import {
  IconExpand,
  IconMuted,
  IconPlay,
  IconShare,
  IconThumbDown,
  IconThumbUp,
  IconVolume,
  IconWarning,
} from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { gradientForChannelId, initialsFromLabel } from "@/lib/channel-avatar";
import {
  toBrowserChannelAvatarUrl,
  toBrowserUpstreamImageUrl,
} from "@/lib/channel-avatar-proxy";
import { cn } from "@/lib/utils";
import { formatPublishedLabel, formatViews } from "@/lib/video-display";
import { applyVideoThumbnailImgError } from "@/lib/video-thumbnail-url";
import { isBusy } from "@/player/core/media-state";
import type { ShortRole } from "@/player/core/shorts-feed";
import type { PlayerEngine } from "@/player/engine/create-player-engine";
import { PlayerSurface, usePlayerState } from "@/player/react/player-context";
import { ProgressBar } from "@/player/ui/progress-bar";
import type { PlaybackPlanResult } from "@/server/playback/plan.types";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

/** Stream URLs stay valid well past this; a short seen again reuses its plan. */
const PLAN_STALE_MS = 5 * 60_000;

function thumbnailFor(video: UnifiedVideo): string {
  return (
    toBrowserUpstreamImageUrl(video.thumbnailUrl) ??
    `https://i.ytimg.com/vi/${encodeURIComponent(video.videoId)}/hqdefault.jpg`
  );
}

/** The plan result's video, whatever its status. */
export function planVideoId(result: PlaybackPlanResult): string {
  return result.status === "ok" ? result.plan.videoId : result.videoId;
}

function ActionButton({
  label,
  caption,
  pressed,
  onClick,
  children,
}: {
  label: string;
  caption: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 text-[13px] font-semibold text-white md:text-fg-2"
    >
      <span
        className={cn(
          "grid size-12 place-items-center rounded-full transition-colors md:size-[52px] [&_svg]:size-6",
          pressed
            ? "bg-white text-black"
            : "bg-black/45 hover:bg-black/60 md:bg-raised md:text-fg md:hover:bg-line",
        )}
      >
        {children}
      </span>
      {caption}
    </button>
  );
}

/** Like, less like this, share and open as a regular video. */
function ShortActions({
  video,
  active,
  signedIn,
  currentTime,
}: {
  video: UnifiedVideo;
  active: boolean;
  signedIn: boolean;
  currentTime: number;
}) {
  const utils = trpc.useUtils();
  const input = { videoId: video.videoId };
  const state = trpc.interactions.state.useQuery(input, {
    enabled: signedIn && active,
    staleTime: 60_000,
  });
  const setInteraction = trpc.interactions.set.useMutation({
    onError: () => {
      void utils.interactions.state.invalidate(input);
      toast("Couldn't save that. Try again.");
    },
  });
  const liked = state.data?.like ?? false;
  const disliked = state.data?.dislike ?? false;

  // A like and a "less like this" cancel each other.
  const choose = (type: "like" | "dislike", on: boolean) => {
    const other = type === "like" ? "dislike" : "like";
    const current = state.data ?? { like: false, dislike: false, save: false };
    utils.interactions.state.setData(input, {
      ...current,
      [type]: on,
      ...(on ? { [other]: false } : {}),
    });
    const details = {
      videoId: video.videoId,
      channelId: video.channelId,
      videoTitle: video.title || undefined,
      channelName: video.channelName,
    };
    setInteraction.mutate({ ...details, type, active: on });
    if (on && current[other]) {
      setInteraction.mutate({ ...details, type: other, active: false });
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/shorts?v=${encodeURIComponent(video.videoId)}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: video.title, url });
      } catch {
        // The viewer closed the share sheet.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link");
    }
  };

  const start = Math.floor(currentTime);
  return (
    <div className="flex flex-col items-center gap-[18px]">
      {signedIn ? (
        <>
          <ActionButton
            label={liked ? "Remove like" : "Like"}
            caption="Like"
            pressed={liked}
            onClick={() => choose("like", !liked)}
          >
            <IconThumbUp />
          </ActionButton>
          <ActionButton
            label="Less like this"
            caption="Less"
            pressed={disliked}
            onClick={() => choose("dislike", !disliked)}
          >
            <IconThumbDown />
          </ActionButton>
        </>
      ) : null}
      <ActionButton label="Share" caption="Share" onClick={() => void share()}>
        <IconShare />
      </ActionButton>
      <Link
        href={`/watch/${encodeURIComponent(video.videoId)}${start > 1 ? `?t=${start}` : ""}`}
        aria-label="Open as a video"
        className="flex flex-col items-center gap-1.5 text-[13px] font-semibold text-white md:text-fg-2"
      >
        <span className="grid size-12 place-items-center rounded-full bg-black/45 text-white hover:bg-black/60 md:size-[52px] md:bg-raised md:text-fg md:hover:bg-line [&_svg]:size-6">
          <IconExpand />
        </span>
        Full
      </Link>
    </div>
  );
}

function SubscribeButton({
  channelId,
  active,
}: {
  channelId: string;
  active: boolean;
}) {
  const utils = trpc.useUtils();
  const input = { channelId };
  const status = trpc.subscriptions.status.useQuery(input, {
    enabled: active,
    staleTime: 60_000,
  });
  const onError = () => {
    void utils.subscriptions.status.invalidate(input);
    toast("Couldn't update your subscription. Try again.");
  };
  const add = trpc.subscriptions.add.useMutation({ onError });
  const remove = trpc.subscriptions.remove.useMutation({ onError });
  if (!status.data) return null;
  const subscribed = status.data.subscribed;
  return (
    <button
      type="button"
      onClick={() => {
        utils.subscriptions.status.setData(input, { subscribed: !subscribed });
        if (subscribed) remove.mutate(input);
        else add.mutate(input);
      }}
      className={cn(
        "h-8 shrink-0 rounded-full px-3 text-[13px] font-semibold",
        subscribed ? "bg-white/20 text-white" : "bg-white text-black",
      )}
    >
      {subscribed ? "Subscribed" : "Subscribe"}
    </button>
  );
}

function ChannelLine({
  video,
  active,
  signedIn,
}: {
  video: UnifiedVideo;
  active: boolean;
  signedIn: boolean;
}) {
  const name = video.channelName;
  if (!name) return null;
  const avatar = toBrowserChannelAvatarUrl(video.channelAvatarUrl);
  const label = (
    <>
      {avatar ? (
        // biome-ignore lint/performance/noImgElement: channel avatar through the app's avatar proxy.
        <img
          src={avatar}
          alt=""
          className="size-9 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold"
          style={{ background: gradientForChannelId(video.channelId ?? name) }}
        >
          {initialsFromLabel(name)}
        </span>
      )}
      <span className="truncate font-bold">{name}</span>
    </>
  );
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {video.channelId ? (
        <Link
          href={`/channel/${encodeURIComponent(video.channelId)}`}
          className="flex min-w-0 items-center gap-2.5 hover:underline"
        >
          {label}
        </Link>
      ) : (
        <span className="flex min-w-0 items-center gap-2.5">{label}</span>
      )}
      {signedIn && video.channelId ? (
        <SubscribeButton channelId={video.channelId} active={active} />
      ) : null}
    </div>
  );
}

/** Why this short won't play, with a way out to the regular watch page. */
function Unplayable({
  video,
  message,
}: {
  video: UnifiedVideo;
  message: string;
}) {
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-black/75 p-6 text-center text-white">
      <div className="flex max-w-60 flex-col items-center gap-3">
        <IconWarning size={28} />
        <p className="font-semibold">{message}</p>
        <Link
          href={`/watch/${encodeURIComponent(video.videoId)}`}
          className="h-10 rounded-card bg-white px-4 leading-10 font-semibold text-black hover:opacity-90"
        >
          Open as a video
        </Link>
      </div>
    </div>
  );
}

function unplayableMessage(result: PlaybackPlanResult): string | null {
  switch (result.status) {
    case "ok":
      return null;
    case "unsupported":
      return result.dashOnly
        ? "This short can't play in the browser."
        : "No playable stream for this short.";
    default:
      return result.message;
  }
}

/**
 * One short: its picture in a 9:16 frame (the whole screen on phones),
 * channel and title over the bottom, actions beside it. The slide plays on
 * the engine the feed lends it while it is the previous, active or next
 * short; further away it only shows its thumbnail.
 */
export function ShortSlide({
  video,
  engine,
  role,
  fetchPlan,
  initialPlan,
  muted,
  onToggleMute,
  signedIn,
}: {
  video: UnifiedVideo;
  engine: PlayerEngine | null;
  role: ShortRole | null;
  /** Fetch this short's plan ahead of time. */
  fetchPlan: boolean;
  initialPlan?: PlaybackPlanResult;
  muted: boolean;
  onToggleMute: () => void;
  signedIn: boolean;
}) {
  const active = role === "active";
  const planQuery = trpc.playback.plan.useQuery(
    { videoId: video.videoId, purpose: "short" },
    {
      enabled: fetchPlan,
      staleTime: PLAN_STALE_MS,
      refetchOnWindowFocus: false,
      initialData: initialPlan,
    },
  );
  const result = planQuery.data;
  const plan = result?.status === "ok" ? result.plan : null;
  const mine = (videoId: string | undefined) => videoId === video.videoId;
  const media = usePlayerState(engine, (s) =>
    mine(s.plan?.videoId) ? s.media : null,
  );
  const started = usePlayerState(
    engine,
    (s) => mine(s.plan?.videoId) && s.currentTime > 0,
  );
  const currentTime = usePlayerState(engine, (s) =>
    active && mine(s.plan?.videoId) ? s.currentTime : 0,
  );
  const videoSize = usePlayerState(engine, (s) =>
    mine(s.plan?.videoId) ? s.videoSize : null,
  );
  const failure = usePlayerState(engine, (s) =>
    mine(s.plan?.videoId) ? s.failure : null,
  );

  // The active short plays, its neighbours wait paused: the next one
  // already buffered, the previous one where the viewer left it.
  useEffect(() => {
    if (!engine || !role || !plan) return;
    if (engine.store.getState().plan?.videoId !== plan.videoId) {
      engine.load(plan, { autoplay: role === "active" });
    } else if (role === "active") {
      engine.play();
    } else {
      engine.pause();
    }
  }, [engine, role, plan]);

  const vertical = !videoSize || videoSize.height >= videoSize.width;
  const aspect = videoSize ? videoSize.width / videoSize.height : 9 / 16;
  const playing = media?.intent === "play" && media.status !== "ended";
  const waiting =
    active &&
    ((fetchPlan && planQuery.isPending) || (media !== null && isBusy(media)));
  const problem = planQuery.isError
    ? "Couldn't load this short."
    : result
      ? unplayableMessage(result)
      : failure;
  const meta = [
    formatViews(video.viewCount),
    formatPublishedLabel(video.publishedText, video.publishedAt),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      aria-label={video.title}
      className="relative flex h-full snap-start snap-always items-center justify-center gap-5 md:px-6 md:py-8"
    >
      <div
        className="relative h-full w-full overflow-hidden bg-black md:aspect-(--short-aspect) md:w-auto md:max-w-full md:rounded-[14px]"
        style={{ "--short-aspect": aspect } as CSSProperties}
      >
        {started ? null : (
          // biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain, until the first frame.
          <img
            src={thumbnailFor(video)}
            alt=""
            loading={fetchPlan ? "eager" : "lazy"}
            onError={(event) =>
              applyVideoThumbnailImgError(event.currentTarget)
            }
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {engine && role ? (
          <PlayerSurface
            engine={engine}
            slot="shorts"
            className={cn(
              "absolute inset-0 bg-transparent",
              // A vertical short fills a phone screen; a wide one stays whole.
              vertical && "max-md:[&_video]:object-cover",
            )}
          />
        ) : null}

        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => engine?.togglePlay()}
          disabled={!active || !media}
          className="absolute inset-0 cursor-default"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgb(10_12_17/0.85)_0%,rgb(10_12_17/0)_38%)]"
        />
        {active && media && !playing && !waiting ? (
          <span className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="glass grid size-16 place-items-center rounded-full text-white [&_svg]:size-7">
              <IconPlay />
            </span>
          </span>
        ) : null}
        {waiting && !problem ? (
          <output
            aria-label="Loading"
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <span className="size-12 animate-spin rounded-full border-4 border-white/25 border-t-white" />
          </output>
        ) : null}

        <button
          type="button"
          aria-label={muted ? "Unmute (m)" : "Mute (m)"}
          onClick={onToggleMute}
          className="glass absolute top-3.5 right-3.5 grid size-11 place-items-center rounded-full text-white [&_svg]:size-[22px]"
        >
          {muted ? <IconMuted /> : <IconVolume />}
        </button>

        <div className="pointer-events-none absolute inset-x-[18px] bottom-[26px] flex flex-col gap-2.5 text-white max-md:right-20 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
          <ChannelLine video={video} active={active} signedIn={signedIn} />
          <span className="clamp-2 text-base leading-[1.35] font-semibold">
            {video.title}
          </span>
          {meta ? (
            <span className="text-[13px] text-white/80">{meta}</span>
          ) : null}
        </div>
        {active && media ? (
          <ProgressBar engine={engine} variant="line" />
        ) : null}

        {problem && fetchPlan ? (
          <Unplayable video={video} message={problem} />
        ) : null}

        <div className="absolute right-2 bottom-24 md:hidden">
          <ShortActions
            video={video}
            active={active}
            signedIn={signedIn}
            currentTime={currentTime}
          />
        </div>
      </div>
      <div className="hidden self-end pb-3 md:block">
        <ShortActions
          video={video}
          active={active}
          signedIn={signedIn}
          currentTime={currentTime}
        />
      </div>
    </section>
  );
}
