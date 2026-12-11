"use client";

import { useState } from "react";
import { IconButton } from "@/components/ui/button";
import {
  IconBlock,
  IconCheck,
  IconClock,
  IconMore,
  IconPlaylistAdd,
  IconThumbDown,
  IconThumbUp,
} from "@/components/ui/icons";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { PlaylistSheet } from "@/components/videos/playlist-sheet";
import {
  type ActionVideo,
  useVideoCardActions,
} from "@/components/videos/use-video-card-actions";
import { cn } from "@/lib/utils";

/**
 * The "⋯" menu of a video card. Recommendations add "Less like this" and
 * "Don't recommend" with the reason they were picked; both hide the card.
 */
export function VideoCardMenu({
  video,
  reason,
  recommended = false,
  appearance = "card",
}: {
  video: ActionVideo;
  reason?: string | null;
  recommended?: boolean;
  /** `card` sits beside a card title; `hero` is a glass button over artwork. */
  appearance?: "card" | "hero";
}) {
  // Interaction state loads once the pointer or focus reaches the button, so
  // a page of cards doesn't fetch it for every video.
  const [armed, setArmed] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const actions = useVideoCardActions(video, { loadState: armed });
  const arm = () => setArmed(true);

  return (
    <>
      <Menu
        label="Video options"
        trigger={(triggerProps) => (
          <IconButton
            {...triggerProps}
            label="More options"
            variant={appearance === "hero" ? "glass" : "ghost"}
            size={appearance === "hero" ? "lg" : "sm"}
            shape={appearance === "hero" ? "square" : "round"}
            onPointerEnter={arm}
            onFocus={arm}
            className={cn(
              appearance === "card" &&
                "text-muted hover:text-fg [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100",
            )}
          >
            <IconMore />
          </IconButton>
        )}
      >
        {reason ? (
          <p className="max-w-72 px-3 pt-2 pb-2.5 text-sm text-reason">
            {reason}
          </p>
        ) : null}
        <MenuItem
          icon={actions.saved ? <IconCheck /> : <IconClock />}
          onSelect={() => void actions.toggleWatchLater()}
          disabled={actions.pending}
        >
          {actions.saved ? "Remove from Watch later" : "Save to Watch later"}
        </MenuItem>
        <MenuItem
          icon={<IconPlaylistAdd />}
          onSelect={() => setPlaylistOpen(true)}
        >
          Save to playlist…
        </MenuItem>
        <MenuItem
          icon={<IconThumbUp />}
          onSelect={() => void actions.toggleLike()}
          disabled={actions.pending}
        >
          {actions.liked ? "Remove like" : "Like"}
        </MenuItem>
        {recommended ? (
          <>
            <MenuSeparator />
            <MenuItem
              icon={<IconThumbDown />}
              onSelect={() => void actions.lessLikeThis()}
              disabled={actions.pending}
            >
              Less like this
            </MenuItem>
            {video.channelId ? (
              <MenuItem
                icon={<IconBlock />}
                onSelect={() => void actions.blockRecommendationChannel()}
                disabled={actions.pending}
              >
                {video.channelName
                  ? `Don't recommend ${video.channelName}`
                  : "Don't recommend this channel"}
              </MenuItem>
            ) : null}
          </>
        ) : null}
      </Menu>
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
