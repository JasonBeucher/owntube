"use client";

import { useState } from "react";
import { IconButton } from "@/components/ui/button";
import { IconCheck, IconPlus } from "@/components/ui/icons";
import {
  type ActionVideo,
  useVideoCardActions,
} from "@/components/videos/use-video-card-actions";

/**
 * Watch later as a quick button over a still. It shows on hover or focus of
 * the enclosing `group` and loads the saved state once reached, like the card
 * menu. Touch screens leave it out: the card menu has the same action.
 */
export function WatchLaterButton({ video }: { video: ActionVideo }) {
  const [armed, setArmed] = useState(false);
  const actions = useVideoCardActions(video, { loadState: armed });
  const arm = () => setArmed(true);
  const label = actions.saved
    ? "Remove from Watch later"
    : "Save to Watch later";

  return (
    <IconButton
      label={label}
      title={label}
      variant="overlay"
      size="sm"
      aria-pressed={actions.saved}
      disabled={actions.pending}
      onPointerEnter={arm}
      onFocus={arm}
      onClick={() => void actions.toggleWatchLater()}
      className="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:none)]:hidden"
    >
      {actions.saved ? <IconCheck /> : <IconPlus />}
    </IconButton>
  );
}
