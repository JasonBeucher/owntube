"use client";

import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { IconCheck, IconPlus } from "@/components/ui/icons";
import {
  type ActionVideo,
  useVideoCardActions,
} from "@/components/videos/use-video-card-actions";

/**
 * Watch later as a single button. `corner` sits over a card's still, shows on
 * hover or focus and loads the saved state once reached, like the card menu;
 * `feature` is the labelled glass button of the home feature, which shows
 * the state from the start.
 */
export function WatchLaterButton({
  video,
  appearance,
}: {
  video: ActionVideo;
  appearance: "corner" | "feature";
}) {
  const [armed, setArmed] = useState(appearance === "feature");
  const actions = useVideoCardActions(video, { loadState: armed });
  const arm = () => setArmed(true);
  const label = actions.saved
    ? "Remove from Watch later"
    : "Save to Watch later";
  const icon = actions.saved ? <IconCheck /> : <IconPlus />;

  if (appearance === "corner") {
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
        {icon}
      </IconButton>
    );
  }

  return (
    <>
      <Button
        variant="glass"
        size="lg"
        aria-pressed={actions.saved}
        disabled={actions.pending}
        onClick={() => void actions.toggleWatchLater()}
        className="hidden md:inline-flex"
      >
        {icon}
        {actions.saved ? "Saved" : "Watch later"}
      </Button>
      <IconButton
        label={label}
        variant="glass"
        size="md"
        aria-pressed={actions.saved}
        disabled={actions.pending}
        onClick={() => void actions.toggleWatchLater()}
        className="md:hidden"
      >
        {icon}
      </IconButton>
    </>
  );
}
