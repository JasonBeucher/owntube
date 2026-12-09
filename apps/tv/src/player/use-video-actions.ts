import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { invalidate } from "@/lib/query";
import { toast } from "@/ui/toast";

type Interaction = "like" | "dislike" | "save";

export type VideoRef = {
  videoId: string;
  channelId?: string;
  title?: string;
  channelName?: string;
};

/**
 * Like / dislike / watch later / subscribe for the video on screen.
 * Optimistic, because a remote gives no other sign that a press landed;
 * reverted with a toast when the server refuses.
 */
export function useVideoActions(video: VideoRef | null) {
  const [state, setState] = useState({
    like: false,
    dislike: false,
    save: false,
  });
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const videoId = video?.videoId;
  const channelId = video?.channelId;

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    setState({ like: false, dislike: false, save: false });
    api.interactions.state
      .query({ videoId })
      .then((result) => {
        if (!cancelled) setState(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  useEffect(() => {
    setSubscribed(null);
    if (!channelId) return;
    let cancelled = false;
    api.subscriptions.status
      .query({ channelId })
      .then((result) => {
        if (!cancelled) setSubscribed(result.subscribed);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [channelId]);

  const toggle = useCallback(
    (type: Interaction) => {
      if (!video) return;
      const previous = state;
      const active = !state[type];
      setState({
        ...state,
        [type]: active,
        // Like and dislike exclude each other, as on the web.
        ...(type === "like" && active ? { dislike: false } : {}),
        ...(type === "dislike" && active ? { like: false } : {}),
      });
      api.interactions.set
        .mutate({
          videoId: video.videoId,
          channelId: video.channelId,
          type,
          active,
          videoTitle: video.title || undefined,
          channelName: video.channelName || undefined,
        })
        .then(() => {
          invalidate("library");
          if (type === "save") {
            toast(active ? "Saved to Watch later" : "Removed from Watch later");
          }
        })
        .catch((error: unknown) => {
          setState(previous);
          toast(errorMessage(error));
        });
    },
    [video, state],
  );

  const toggleSubscription = useCallback(() => {
    if (!channelId || subscribed === null) return;
    const next = !subscribed;
    setSubscribed(next);
    (next
      ? api.subscriptions.add.mutate({ channelId })
      : api.subscriptions.remove.mutate({ channelId })
    )
      .then(() => {
        invalidate("subscriptions");
        toast(
          next
            ? `Subscribed to ${video?.channelName ?? "channel"}`
            : "Unsubscribed",
        );
      })
      .catch((error: unknown) => {
        setSubscribed(!next);
        toast(errorMessage(error));
      });
  }, [channelId, subscribed, video?.channelName]);

  return { ...state, subscribed, toggle, toggleSubscription };
}
