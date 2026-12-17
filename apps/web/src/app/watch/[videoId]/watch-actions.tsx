"use client";

import { useState } from "react";
import { shareLink } from "@/app/watch/[videoId]/share-video";
import { Button, IconButton } from "@/components/ui/button";
import {
  IconBlock,
  IconCheck,
  IconClock,
  IconEye,
  IconMore,
  IconPlaylistAdd,
  IconShare,
  IconThumbDown,
  IconThumbUp,
} from "@/components/ui/icons";
import { Menu, MenuItem } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { PlaylistSheet } from "@/components/videos/playlist-sheet";
import {
  type ActionVideo,
  useVideoCardActions,
} from "@/components/videos/use-video-card-actions";
import { cn } from "@/lib/utils";

/** A toggle that is on: the inverse colors, like a selected chip. */
const PRESSED = "bg-inverse text-inverse-fg hover:bg-inverse hover:opacity-90";

/**
 * Copies through a selected field, for pages served without HTTPS where
 * `navigator.clipboard` is missing or refuses. Focus goes back where it was.
 */
function copyWithSelection(text: string): Promise<void> {
  const focused = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (focused instanceof HTMLElement) focused.focus();
  return copied ? Promise.resolve() : Promise.reject(new Error("Copy failed"));
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Refused (insecure page, no permission): the selection copy may work.
    }
  }
  await copyWithSelection(text);
}

async function shareVideo(videoId: string, title: string) {
  const url = new URL(
    `/watch/${encodeURIComponent(videoId)}`,
    window.location.origin,
  ).href;
  const outcome = await shareLink(
    { url, title },
    {
      share:
        typeof navigator.share === "function"
          ? (target) => navigator.share(target)
          : undefined,
      copy: copyText,
    },
  );
  if (outcome === "copied") toast("Link copied");
  else if (outcome === "failed") toast("Couldn't copy the link");
}

/**
 * The row under the title: like or "less like this", Watch later, a
 * playlist, share, and "Don't recommend" the channel. Everything but share
 * needs an account, so a visitor only gets share. On a phone the row
 * scrolls sideways, edge to edge.
 */
export function WatchActions({
  video,
  signedIn,
}: {
  video: ActionVideo & { title: string };
  signedIn: boolean;
}) {
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const actions = useVideoCardActions(video, { loadState: signedIn });
  // The optimistic state has already flipped; a second click before the
  // server answers would race it.
  const unlessPending = (action: () => Promise<void>) => () => {
    if (!actions.pending) void action();
  };

  return (
    <>
      <div className="no-scrollbar -mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        {signedIn ? (
          <>
            <div className="flex shrink-0">
              <Button
                size="sm"
                aria-pressed={actions.liked}
                onClick={unlessPending(actions.toggleLike)}
                className={cn(
                  "rounded-l-full rounded-r-none pr-3",
                  actions.liked && PRESSED,
                )}
              >
                <IconThumbUp size={18} />
                Like
              </Button>
              <Button
                size="sm"
                aria-pressed={actions.disliked}
                aria-label="Less like this"
                title="Less like this"
                onClick={unlessPending(
                  actions.disliked
                    ? actions.undoLessLikeThis
                    : actions.lessLikeThis,
                )}
                className={cn(
                  "rounded-l-none rounded-r-full border-l border-line pr-3.5 pl-3",
                  actions.disliked && PRESSED,
                )}
              >
                <IconThumbDown size={18} />
              </Button>
            </div>
            <Button
              size="sm"
              aria-pressed={actions.saved}
              onClick={unlessPending(actions.toggleWatchLater)}
              className={cn("rounded-full", actions.saved && PRESSED)}
            >
              {actions.saved ? (
                <IconCheck size={18} />
              ) : (
                <IconClock size={18} />
              )}
              Watch later
            </Button>
            <Button
              size="sm"
              onClick={() => setPlaylistOpen(true)}
              className="rounded-full"
            >
              <IconPlaylistAdd size={18} />
              Save
            </Button>
          </>
        ) : null}
        <Button
          size="sm"
          onClick={() => void shareVideo(video.videoId, video.title)}
          className="rounded-full"
        >
          <IconShare size={18} />
          Share
        </Button>
        {signedIn ? (
          <Menu
            label="More actions"
            trigger={(triggerProps) => (
              <IconButton
                {...triggerProps}
                label="More actions"
                variant="secondary"
                size="sm"
              >
                <IconMore />
              </IconButton>
            )}
          >
            <MenuItem
              icon={<IconEye />}
              onSelect={unlessPending(actions.markWatched)}
              disabled={actions.pending}
            >
              Mark as watched
            </MenuItem>
            {video.channelId ? (
              <MenuItem
                icon={<IconBlock />}
                onSelect={unlessPending(actions.blockRecommendationChannel)}
                disabled={actions.pending}
              >
                {video.channelName
                  ? `Don't recommend ${video.channelName}`
                  : "Don't recommend this channel"}
              </MenuItem>
            ) : null}
          </Menu>
        ) : null}
      </div>
      {playlistOpen ? (
        <PlaylistSheet
          videoTitle={video.title}
          pending={actions.pending}
          onAdd={actions.addToPlaylist}
          onCreate={actions.createPlaylistWithVideo}
          onClose={() => setPlaylistOpen(false)}
        />
      ) : null}
    </>
  );
}
