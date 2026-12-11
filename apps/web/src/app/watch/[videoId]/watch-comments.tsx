"use client";

import Link from "next/link";
import { type RefObject, useEffect, useRef, useState } from "react";
import { commentCountLabel } from "@/app/watch/[videoId]/comment-count";
import { RichText } from "@/app/watch/[videoId]/rich-text";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IconCheck, IconThumbUp } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactCount } from "@/lib/video-display";
import { compactRichTextParts, parseRichText } from "@/lib/watch-rich-text";
import type {
  CommentSort,
  UnifiedComment,
} from "@/server/services/proxy.types";
import { trpc } from "@/trpc/react";

const SORTS: { value: CommentSort; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "new", label: "Newest" },
];
const SKELETON_KEYS = ["a", "b", "c"] as const;

/**
 * True while the element is within a screen of the viewport; with `once`,
 * stays true from the first time it gets there.
 */
function useNearViewport(
  ref: RefObject<HTMLElement | null>,
  { active = true, once = false }: { active?: boolean; once?: boolean } = {},
) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const intersecting = entries[0]?.isIntersecting ?? false;
        setNear(intersecting);
        if (intersecting && once) observer.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, active, once]);
  return near;
}

/** Pages can overlap when the upstream shifts between requests. */
function uniqueComments(
  pages: readonly { comments: UnifiedComment[] }[],
): UnifiedComment[] {
  const byId = new Map<string, UnifiedComment>();
  for (const page of pages) {
    for (const comment of page.comments) {
      if (!byId.has(comment.commentId)) byId.set(comment.commentId, comment);
    }
  }
  return [...byId.values()];
}

function AuthorName({ comment }: { comment: UnifiedComment }) {
  return (
    <>
      {comment.author}
      {comment.isVerified ? (
        <>
          <IconCheck size={14} className="text-muted" />
          <span className="sr-only">Verified</span>
        </>
      ) : null}
    </>
  );
}

function CommentSkeleton() {
  return (
    <div aria-hidden="true" className="flex gap-3">
      <Skeleton className="size-10 shrink-0 rounded-full" />
      <div className="flex flex-1 flex-col gap-2 pt-1">
        <Skeleton className="h-3.5 w-40 rounded-badge" />
        <Skeleton className="h-4 w-11/12 rounded-badge" />
        <Skeleton className="h-4 w-3/5 rounded-badge" />
      </div>
    </div>
  );
}

function Comment({
  comment,
  videoId,
}: {
  comment: UnifiedComment;
  videoId: string;
}) {
  const likes = formatCompactCount(comment.likeCount || undefined);
  const replies = comment.replyCount ?? 0;
  const channelHref = comment.authorId
    ? `/channel/${encodeURIComponent(comment.authorId)}`
    : null;
  const avatar = (
    <ChannelAvatar
      channelId={comment.authorId}
      // Handles start with "@"; the initials come from the name after it.
      name={comment.author.replace(/^@/, "")}
      avatarUrl={comment.authorAvatarUrl}
      loading="lazy"
      className="size-10 text-sm"
    />
  );

  return (
    <li className="flex gap-3">
      {channelHref ? (
        <Link href={channelHref} tabIndex={-1} className="shrink-0">
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          {channelHref ? (
            <Link
              href={channelHref}
              className="inline-flex items-center gap-1 font-semibold hover:underline"
            >
              <AuthorName comment={comment} />
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold">
              <AuthorName comment={comment} />
            </span>
          )}
          {comment.publishedText ? (
            <span className="text-muted">{comment.publishedText}</span>
          ) : null}
          {comment.isPinned ? <Badge>Pinned</Badge> : null}
        </div>
        <p className="text-md leading-relaxed break-words whitespace-pre-line text-fg-2">
          <RichText
            parts={compactRichTextParts(parseRichText(comment.text))}
            videoId={videoId}
          />
        </p>
        {likes || replies > 0 ? (
          <p className="flex flex-wrap items-center gap-x-4 text-sm text-muted">
            {likes ? (
              <span className="inline-flex items-center gap-1.5">
                <IconThumbUp size={15} />
                <span className="sr-only">Likes: </span>
                {likes}
              </span>
            ) : null}
            {replies > 0 ? (
              <span>
                {formatCompactCount(replies)}{" "}
                {replies === 1 ? "reply" : "replies"}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * The video's comments, top or newest first. They load once the section
 * nears the viewport, so they never compete with the video for the
 * upstream, and the next page loads as the list's end comes near.
 */
export function WatchComments({
  videoId,
  className,
}: {
  videoId: string;
  className?: string;
}) {
  const [sortBy, setSortBy] = useState<CommentSort>("top");
  const sectionRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const reached = useNearViewport(sectionRef, { once: true });

  const query = trpc.video.comments.useInfiniteQuery(
    { videoId, sortBy },
    {
      enabled: reached,
      staleTime: 5 * 60_000,
      getNextPageParam: (page) => page.continuation ?? undefined,
    },
  );
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } =
    query;
  const pages = query.data?.pages ?? [];
  const firstPage = pages[0];
  const comments = uniqueComments(pages);
  const disabled = firstPage?.disabled === true;
  const count = commentCountLabel({
    total: firstPage?.commentCount,
    loaded: comments.length,
    hasMore: hasNextPage,
  });

  const endNear = useNearViewport(endRef, {
    active: hasNextPage && !disabled,
  });
  // A failed page waits for the retry button instead of looping.
  useEffect(() => {
    if (endNear && hasNextPage && !isFetching && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [endNear, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="watch-comments-title"
      className={className}
    >
      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <h2
          id="watch-comments-title"
          className="font-display text-h2 font-bold"
        >
          Comments
          {count ? (
            <span className="ml-2 font-sans text-lg font-semibold text-muted">
              {count}
            </span>
          ) : null}
        </h2>
        {disabled ? null : (
          <fieldset className="flex gap-2">
            <legend className="sr-only">Sort comments</legend>
            {SORTS.map((sort) => (
              <Chip
                key={sort.value}
                selected={sortBy === sort.value}
                onClick={() => setSortBy(sort.value)}
              >
                {sort.label}
              </Chip>
            ))}
          </fieldset>
        )}
      </div>

      {query.isPending ? (
        <div aria-busy="true" className="flex flex-col gap-6">
          {SKELETON_KEYS.map((key) => (
            <CommentSkeleton key={key} />
          ))}
        </div>
      ) : query.isError && comments.length === 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-md text-muted">Comments couldn't load.</p>
          <Button
            size="sm"
            onClick={() => void query.refetch()}
            disabled={isFetching}
          >
            Try again
          </Button>
        </div>
      ) : disabled ? (
        <p className="text-md text-muted">
          Comments are turned off for this video.
        </p>
      ) : comments.length === 0 ? (
        <p className="text-md text-muted">No comments yet.</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {comments.map((comment) => (
            <Comment
              key={comment.commentId}
              comment={comment}
              videoId={videoId}
            />
          ))}
        </ul>
      )}

      {hasNextPage && !disabled ? (
        <div ref={endRef} className="mt-6">
          {isFetchNextPageError ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <p className="text-md text-muted">More comments couldn't load.</p>
              <Button
                size="sm"
                onClick={() => void fetchNextPage()}
                disabled={isFetching}
              >
                Try again
              </Button>
            </div>
          ) : (
            <div aria-busy="true" className="flex flex-col gap-6">
              <CommentSkeleton />
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
