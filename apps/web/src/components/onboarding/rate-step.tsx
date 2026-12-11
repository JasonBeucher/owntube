"use client";

import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import {
  StepActions,
  StepHeader,
} from "@/components/onboarding/onboarding-step";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconNext, IconThumbDown, IconThumbUp } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { toBrowserUpstreamImageUrl } from "@/lib/channel-avatar-proxy";
import {
  filterVideosBySessionDislikes,
  type SessionDislike,
} from "@/lib/taste-deck-filter";
import { formatDuration, formatPublishedLabel } from "@/lib/video-display";
import { applyVideoThumbnailImgError } from "@/lib/video-thumbnail-url";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

type Dislike = SessionDislike & { channelName?: string };

/** Interaction fields are bounded server-side; blank values are left out. */
function boundedText(value: string | undefined, max: number) {
  const text = value?.trim().slice(0, max);
  return text ? text : undefined;
}

/** Channel names to show for the session's dislikes, latest four. */
function hiddenChannelLabels(dislikes: readonly Dislike[]): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const dislike of dislikes) {
    if (!dislike.channelId || seen.has(dislike.channelId)) continue;
    seen.add(dislike.channelId);
    labels.push(dislike.channelName ?? dislike.channelId);
  }
  return labels.slice(-4);
}

function DeckPanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-5 text-md text-fg-2">
      {children}
    </div>
  );
}

export function RateStep({
  headingRef,
  error,
  onError,
  onBack,
  onFinish,
  finishing,
}: {
  headingRef: Ref<HTMLHeadingElement>;
  error: string | null;
  onError: (message: string | null) => void;
  onBack: () => void;
  /** Marks setup complete and moves to the last step. */
  onFinish: () => Promise<void>;
  finishing: boolean;
}) {
  const utils = trpc.useUtils();
  const vote = trpc.interactions.set.useMutation();
  const deck = trpc.taste.deck.useQuery(undefined, {
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
  });
  /** Null until the first deck arrives. */
  const [queue, setQueue] = useState<UnifiedVideo[] | null>(null);
  const [dislikes, setDislikes] = useState<Dislike[]>([]);
  const [answered, setAnswered] = useState(0);
  const [voting, setVoting] = useState(false);
  // State lags a render behind: a double click must not vote twice.
  const votingRef = useRef(false);
  const seeded = useRef(false);
  // The deck is refetched (and reshuffled) after every vote but only excludes
  // videos with a recorded interaction, so skipped ones are filtered here.
  const skippedIds = useRef(new Set<string>());

  const queueFrom = (videos: readonly UnifiedVideo[], from: Dislike[]) =>
    filterVideosBySessionDislikes(
      videos.filter((video) => !skippedIds.current.has(video.videoId)),
      from,
    );

  useEffect(() => {
    if (seeded.current || !deck.data) return;
    seeded.current = true;
    setQueue(
      deck.data.videos.filter(
        (video) => !skippedIds.current.has(video.videoId),
      ),
    );
  }, [deck.data]);

  const reload = async () => {
    const result = await deck.refetch();
    if (result.data) setQueue(queueFrom(result.data.videos, dislikes));
  };

  const current = queue?.[0];

  const castVote = async (type: "like" | "dislike") => {
    if (!current || votingRef.current) return;
    votingRef.current = true;
    setVoting(true);
    onError(null);
    try {
      await vote.mutateAsync({
        videoId: current.videoId,
        channelId: current.channelId,
        type,
        active: true,
        videoTitle: boundedText(current.title, 300),
        channelName: boundedText(current.channelName, 200),
      });
      const nextDislikes =
        type === "dislike"
          ? [
              ...dislikes,
              {
                channelId: current.channelId,
                channelName: current.channelName,
                title: current.title,
              },
            ]
          : dislikes;
      setDislikes(nextDislikes);
      setAnswered((count) => count + 1);
      await utils.taste.deck.invalidate();
      const next = await utils.taste.deck.fetch();
      const nextQueue = queueFrom(next.videos, nextDislikes);
      setQueue(nextQueue);
      if (nextQueue.length === 0) await onFinish();
    } catch {
      onError("Could not save your rating. Try again.");
    } finally {
      votingRef.current = false;
      setVoting(false);
    }
  };

  const skip = () => {
    if (!current || votingRef.current) return;
    skippedIds.current.add(current.videoId);
    setQueue((videos) => videos?.slice(1) ?? null);
    setAnswered((count) => count + 1);
  };

  const total = answered + (queue?.length ?? 0);
  const hidden = hiddenChannelLabels(dislikes);
  const published = current
    ? formatPublishedLabel(current.publishedText, current.publishedAt)
    : null;
  const duration = current?.isLive
    ? null
    : formatDuration(current?.durationSeconds);

  let body: ReactNode;
  if (deck.isError) {
    body = (
      <DeckPanel>
        <p>
          Could not load videos to rate. Check your instances in Settings, or
          try again.
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void reload()}
          disabled={deck.isFetching}
        >
          {deck.isFetching ? "Loading…" : "Try again"}
        </Button>
      </DeckPanel>
    );
  } else if (queue === null) {
    body = (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only">Loading videos to rate…</span>
        <Skeleton className="aspect-video w-full rounded-panel" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-2/5" />
      </div>
    );
  } else if (deck.data?.videos.length === 0) {
    body = (
      <DeckPanel>
        <p>
          Nothing to rate right now: no suggestions came back, or you already
          rated or saved all of them. Check your instances in Settings, or try
          again later.
        </p>
        {deck.data.warning ? (
          <p className="text-sm text-muted">{deck.data.warning}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void reload()}
            disabled={deck.isFetching}
          >
            {deck.isFetching ? "Loading…" : "Try again"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void onFinish()}
            disabled={finishing}
          >
            Finish without rating
          </Button>
        </div>
      </DeckPanel>
    );
  } else if (!current) {
    body = (
      <DeckPanel>
        <p>You skipped every video in this batch.</p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void reload()}
          disabled={deck.isFetching}
        >
          {deck.isFetching ? "Loading…" : "Load more"}
        </Button>
      </DeckPanel>
    );
  } else {
    body = (
      <article
        aria-labelledby="rate-video-title"
        className="overflow-hidden rounded-panel bg-surface"
      >
        <div className="relative aspect-video bg-raised">
          {/* biome-ignore lint/performance/noImgElement: upstream thumbnail with the app's fallback chain. */}
          <img
            key={current.videoId}
            src={
              toBrowserUpstreamImageUrl(current.thumbnailUrl) ??
              `https://i.ytimg.com/vi/${encodeURIComponent(current.videoId)}/hqdefault.jpg`
            }
            alt=""
            onError={(event) =>
              applyVideoThumbnailImgError(event.currentTarget)
            }
            className="size-full animate-fade-in object-cover"
          />
          {published ? (
            <Badge variant="overlay" className="absolute top-3 right-3">
              {published}
            </Badge>
          ) : null}
          {duration ? (
            <Badge variant="overlay" className="absolute right-3 bottom-3">
              {duration}
            </Badge>
          ) : null}
        </div>
        <div className="flex flex-col gap-1 px-4 pt-4 pb-5 sm:px-5">
          <h2
            id="rate-video-title"
            className="clamp-2 text-lg leading-snug font-semibold"
          >
            {current.title}
          </h2>
          {current.channelName ? (
            <p className="text-sm text-muted">{current.channelName}</p>
          ) : null}
        </div>
        {/* aria-disabled rather than disabled: keyboard focus stays on the
            button between votes, so Enter can rate the next video. */}
        <div className="grid grid-cols-3 gap-2 px-4 pb-4 sm:px-5 sm:pb-5">
          <Button
            variant="secondary"
            size="lg"
            className="px-2 aria-disabled:opacity-50"
            aria-disabled={voting}
            onClick={() => void castVote("dislike")}
          >
            <IconThumbDown />
            Dislike
          </Button>
          <Button
            variant="ghost"
            size="lg"
            className="px-2 aria-disabled:opacity-50"
            aria-disabled={voting}
            onClick={skip}
          >
            <IconNext size={18} />
            Skip
          </Button>
          <Button
            variant="primary"
            size="lg"
            className="px-2 aria-disabled:opacity-50"
            aria-disabled={voting}
            onClick={() => void castVote("like")}
          >
            <IconThumbUp />
            Like
          </Button>
        </div>
      </article>
    );
  }

  return (
    <section className="flex flex-col gap-8">
      <StepHeader
        headingRef={headingRef}
        title="Rate a few videos"
        description="Like for more of the same. Dislike hides that channel and similar titles for the rest of setup. Skip when unsure."
      />

      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-label="Videos rated"
          aria-valuemin={0}
          aria-valuemax={Math.max(total, 1)}
          aria-valuenow={answered}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{
              width: `${total > 0 ? Math.round((answered / total) * 100) : 0}%`,
            }}
          />
        </div>
        <span className="min-w-12 text-right text-sm text-muted tabular-nums">
          {queue === null ? null : `${answered} / ${total}`}
        </span>
      </div>

      {body}

      {hidden.length > 0 ? (
        <p className="text-sm text-muted">
          <span className="font-semibold text-fg-2">Hidden during setup:</span>{" "}
          {hidden.join(" · ")}
        </p>
      ) : null}

      <StepActions error={error}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          Back
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="ml-auto"
          onClick={() => void onFinish()}
          disabled={finishing}
        >
          {finishing ? "Saving…" : "Finish setup"}
        </Button>
      </StepActions>
    </section>
  );
}
