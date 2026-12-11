"use client";

import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import {
  filterChannels,
  type SubscribedChannel,
  type SubscriptionFeedPage,
  withoutChannelUploads,
} from "@/components/subscriptions/subscriptions-data";
import { Button } from "@/components/ui/button";
import { IconSearch, IconWarning } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/trpc/react";

/** Lists longer than this get a filter field. */
const FILTER_FROM = 10;
const LOADING_ROWS = ["a", "b", "c", "d", "e"] as const;

/**
 * Unsubscribes and subscribes again from the list. A channel left stays in
 * the list, its button flipped, so a slip is undone in place; the rows
 * unsubscribed are dropped from the cached list when the sheet closes.
 */
function useSubscriptionToggle() {
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  const add = trpc.subscriptions.add.useMutation();
  const remove = trpc.subscriptions.remove.useMutation();
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const [failed, setFailed] = useState<string | null>(null);

  const leftRef = useRef(left);
  leftRef.current = left;
  useEffect(
    () => () => {
      const gone = leftRef.current;
      if (gone.size === 0) return;
      utils.subscriptions.listDetailed.setData(undefined, (rows) =>
        rows?.filter((row) => !gone.has(row.channelId)),
      );
    },
    [utils],
  );

  async function toggle(channel: SubscribedChannel) {
    const { channelId } = channel;
    const subscribing = left.has(channelId);
    setFailed(null);
    setPending((ids) => new Set(ids).add(channelId));
    try {
      if (subscribing) await add.mutateAsync({ channelId });
      else await remove.mutateAsync({ channelId });
      setLeft((ids) => {
        const next = new Set(ids);
        if (subscribing) next.delete(channelId);
        else next.add(channelId);
        return next;
      });
      utils.subscriptions.status.setData(
        { channelId },
        { subscribed: subscribing },
      );
      if (subscribing) {
        void utils.subscriptions.mergedFeedInfinite.invalidate();
      } else {
        queryClient.setQueriesData<InfiniteData<SubscriptionFeedPage>>(
          {
            queryKey: getQueryKey(
              trpc.subscriptions.mergedFeedInfinite,
              undefined,
              "infinite",
            ),
          },
          (data) => withoutChannelUploads(data, channelId),
        );
      }
      void utils.subscriptions.list.invalidate();
      void utils.subscriptions.listSidebar.invalidate();
    } catch {
      setFailed(channel.channelName);
    } finally {
      setPending((ids) => {
        const next = new Set(ids);
        next.delete(channelId);
        return next;
      });
    }
  }

  return { left, pending, failed, toggle };
}

function ChannelRow({
  channel,
  subscribed,
  pending,
  onToggle,
}: {
  channel: SubscribedChannel;
  subscribed: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      <Link
        href={`/channel/${encodeURIComponent(channel.channelId)}`}
        className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-card px-2 py-1.5 transition-colors hover:bg-raised"
      >
        <ChannelAvatar
          channelId={channel.channelId}
          name={channel.channelName}
          avatarUrl={channel.avatarUrl}
          loading="lazy"
          className="size-10 text-sm"
        />
        <span className="truncate text-md font-semibold">
          {channel.channelName}
        </span>
      </Link>
      <Button
        size="sm"
        variant={subscribed ? "secondary" : "primary"}
        disabled={pending}
        aria-label={
          subscribed
            ? `Unsubscribe from ${channel.channelName}`
            : `Subscribe to ${channel.channelName}`
        }
        onClick={onToggle}
        className="min-w-[7.5rem]"
      >
        {subscribed ? "Unsubscribe" : "Subscribe"}
      </Button>
    </li>
  );
}

/** Every channel followed, A to Z, with a filter on long lists. */
export function ManageChannelsSheet({ onClose }: { onClose: () => void }) {
  const channels = trpc.subscriptions.listDetailed.useQuery();
  const [query, setQuery] = useState("");
  const filterId = useId();
  const { left, pending, failed, toggle } = useSubscriptionToggle();

  const rows = channels.data;
  const shown = useMemo(() => filterChannels(rows ?? [], query), [rows, query]);
  const following = rows ? rows.length - left.size : null;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Your channels"
      description={
        following === null
          ? undefined
          : `You follow ${following} channel${following === 1 ? "" : "s"}.`
      }
    >
      {rows && rows.length > FILTER_FROM ? (
        <div className="sticky top-0 z-10 bg-surface pt-1 pb-3">
          <label htmlFor={filterId} className="sr-only">
            Filter channels
          </label>
          <div className="relative">
            <IconSearch
              size={18}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            />
            <Input
              id={filterId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter channels"
              autoComplete="off"
              className="pl-10"
            />
          </div>
        </div>
      ) : null}

      {failed ? (
        <p role="alert" className="mb-2 text-sm text-live">
          Couldn't update your subscription to {failed}. Try again.
        </p>
      ) : null}

      {rows ? (
        shown.length > 0 ? (
          <ul className="flex flex-col pb-1">
            {shown.map((channel) => (
              <ChannelRow
                key={channel.channelId}
                channel={channel}
                subscribed={!left.has(channel.channelId)}
                pending={pending.has(channel.channelId)}
                onToggle={() => void toggle(channel)}
              />
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-md text-muted">
            {rows.length === 0
              ? "You don't follow any channels."
              : `No channel matches “${query.trim()}”.`}
          </p>
        )
      ) : channels.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 py-2 text-md"
        >
          <IconWarning className="text-warn" />
          <p>
            Your channels couldn't load.{" "}
            <span className="text-muted">
              The video sources may be slow or unreachable.
            </span>
          </p>
          <Button
            size="sm"
            onClick={() => void channels.refetch()}
            disabled={channels.isFetching}
          >
            {channels.isFetching ? "Retrying…" : "Retry"}
          </Button>
        </div>
      ) : (
        <div aria-busy="true" className="flex flex-col gap-1 pb-1">
          <span className="sr-only">Loading your channels</span>
          {LOADING_ROWS.map((key) => (
            <div key={key} className="flex items-center gap-3 py-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <Skeleton className="h-4 flex-1 rounded-badge" />
              <Skeleton className="h-9 w-[7.5rem]" />
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
