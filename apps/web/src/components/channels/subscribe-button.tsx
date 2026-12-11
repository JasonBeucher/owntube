"use client";

import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

const LOOKS = {
  /** On the page background. */
  solid: {
    base: "h-9 px-4 text-sm",
    subscribed: "bg-raised text-fg hover:bg-raised-hover",
    unsubscribed: "bg-fg text-bg hover:opacity-90",
  },
  /** Over a video. */
  overlay: {
    base: "h-8 px-3 text-[13px]",
    subscribed: "bg-white/20 text-white",
    unsubscribed: "bg-white text-black",
  },
};

/**
 * Subscribes to a channel or stops, flipping at once and rolling back if
 * the server refuses. Only for signed-in viewers; it stays hidden until the
 * current status is known, and `enabled: false` holds off asking for it.
 */
export function SubscribeButton({
  channelId,
  enabled = true,
  look = "solid",
  className,
}: {
  channelId: string;
  enabled?: boolean;
  look?: keyof typeof LOOKS;
  className?: string;
}) {
  const utils = trpc.useUtils();
  const input = { channelId };
  const status = trpc.subscriptions.status.useQuery(input, {
    enabled,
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
  const style = LOOKS[look];
  return (
    <button
      type="button"
      aria-pressed={subscribed}
      onClick={() => {
        utils.subscriptions.status.setData(input, { subscribed: !subscribed });
        if (subscribed) remove.mutate(input);
        else add.mutate(input);
      }}
      className={cn(
        "shrink-0 rounded-full font-semibold transition-colors",
        style.base,
        subscribed ? style.subscribed : style.unsubscribed,
        className,
      )}
    >
      {subscribed ? "Subscribed" : "Subscribe"}
    </button>
  );
}
