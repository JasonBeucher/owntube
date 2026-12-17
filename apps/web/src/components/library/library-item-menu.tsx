"use client";

import { useState } from "react";
import { IconButton } from "@/components/ui/button";
import {
  IconCheck,
  IconClock,
  IconEye,
  IconMore,
  IconPlaylistAdd,
  IconTrash,
} from "@/components/ui/icons";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { PlaylistSheet } from "@/components/videos/playlist-sheet";
import {
  type ActionVideo,
  useVideoCardActions,
} from "@/components/videos/use-video-card-actions";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

/**
 * The "⋯" menu of a video in My owntube: Watch later, save to a playlist,
 * and removing it from the list it sits in. The lists of this screen are
 * refreshed after each change so the video shows up where it went.
 */
export function LibraryItemMenu({
  video,
  removeLabel,
  onRemove,
  offerWatchLater = true,
  offerMarkWatched = true,
  appearance = "row",
}: {
  video: ActionVideo;
  removeLabel: string;
  onRemove: () => void;
  /** Off in Watch later itself, where removing is the same action. */
  offerWatchLater?: boolean;
  /** Off on history rows that are already completed. */
  offerMarkWatched?: boolean;
  /** `row` is always visible; `card` appears with the card's hover or focus. */
  appearance?: "row" | "card";
}) {
  const utils = trpc.useUtils();
  // Interaction state loads once the pointer or focus reaches the button, so
  // a long list doesn't fetch it for every video.
  const [armed, setArmed] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const actions = useVideoCardActions(video, {
    loadState: armed && offerWatchLater,
  });
  const arm = () => setArmed(true);

  async function toggleWatchLater() {
    await actions.toggleWatchLater();
    await utils.interactions.list.invalidate({ type: "save" });
  }

  async function addToPlaylist(playlist: { id: number; name: string }) {
    await actions.addToPlaylist(playlist);
    await utils.playlists.items.invalidate({ playlistId: playlist.id });
  }

  async function createPlaylistWithVideo(name: string) {
    await actions.createPlaylistWithVideo(name);
    await utils.playlists.items.invalidate();
  }

  return (
    <>
      <Menu
        label="Video options"
        trigger={(triggerProps) => (
          <IconButton
            {...triggerProps}
            label="More options"
            size="sm"
            onPointerEnter={arm}
            onFocus={arm}
            className={cn(
              "text-muted hover:text-fg",
              appearance === "card" &&
                "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100",
            )}
          >
            <IconMore />
          </IconButton>
        )}
      >
        {offerWatchLater ? (
          <MenuItem
            icon={actions.saved ? <IconCheck /> : <IconClock />}
            onSelect={() => void toggleWatchLater()}
            disabled={actions.pending}
          >
            {actions.saved ? "Remove from Watch later" : "Save to Watch later"}
          </MenuItem>
        ) : null}
        <MenuItem
          icon={<IconPlaylistAdd />}
          onSelect={() => setPlaylistOpen(true)}
        >
          Save to playlist…
        </MenuItem>
        {offerMarkWatched ? (
          <MenuItem
            icon={<IconEye />}
            onSelect={() => void actions.markWatched()}
            disabled={actions.pending}
          >
            Mark as watched
          </MenuItem>
        ) : null}
        <MenuSeparator />
        <MenuItem icon={<IconTrash />} onSelect={onRemove}>
          {removeLabel}
        </MenuItem>
      </Menu>
      {playlistOpen ? (
        <PlaylistSheet
          videoTitle={video.title}
          pending={actions.pending}
          onAdd={addToPlaylist}
          onCreate={createPlaylistWithVideo}
          onClose={() => setPlaylistOpen(false)}
        />
      ) : null}
    </>
  );
}
