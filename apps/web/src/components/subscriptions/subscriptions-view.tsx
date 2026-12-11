"use client";

import Link from "next/link";
import { useState } from "react";
import { RailSkeleton } from "@/components/home/home-rails";
import { ManageChannelsSheet } from "@/components/subscriptions/manage-channels-sheet";
import { SubscriptionChannelsRail } from "@/components/subscriptions/subscription-channels-rail";
import {
  FeedNotice,
  SubscriptionFeed,
  SubscriptionFeedSkeleton,
  useSubscriptionFeed,
} from "@/components/subscriptions/subscription-feed";
import { Button } from "@/components/ui/button";
import { IconSubscriptions } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/trpc/react";

/** Channels shown in the row; the rest are in the full list. */
const CHANNEL_ROW_LIMIT = 50;

/** The page title, with the channel count and the list's button once known. */
export function SubscriptionsHeader({
  total,
  onManage,
}: {
  total?: number;
  onManage?: () => void;
}) {
  return (
    <header className="gutter flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
          Subscriptions
        </h1>
        {total === undefined ? (
          <Skeleton className="mt-2 h-4 w-64 max-w-full rounded-badge" />
        ) : total > 0 ? (
          <p className="mt-1.5 text-md text-muted">
            New videos from the {total} channel{total === 1 ? "" : "s"} you
            follow.
          </p>
        ) : null}
      </div>
      {total && onManage ? (
        <Button onClick={onManage}>Manage channels</Button>
      ) : null}
    </header>
  );
}

/** The whole page while its lists load, for the route's loading state too. */
export function SubscriptionsSkeleton() {
  return (
    <>
      <RailSkeleton title="Your channels" orientation="channel" />
      <SubscriptionFeedSkeleton />
    </>
  );
}

function NoSubscriptions() {
  return (
    <div className="gutter flex flex-col items-center gap-2 py-16 text-center md:py-24">
      <IconSubscriptions size={40} className="mb-2 text-muted" />
      <h2 className="font-display text-h2 font-bold">No subscriptions yet</h2>
      <p className="max-w-md text-md text-muted">
        Subscribe to channels you like and their new videos show up here, day by
        day.
      </p>
      <Button asChild variant="primary" className="mt-4">
        <Link href="/search">Find channels</Link>
      </Button>
    </div>
  );
}

/**
 * Subscriptions: the channels followed as a row, then their uploads grouped
 * by day, and the full list of channels to unsubscribe from.
 */
export function SubscriptionsView() {
  const [manageOpen, setManageOpen] = useState(false);
  // Subscribing from a channel page leaves these lists as they were cached,
  // so each visit reads them again; both come from the database alone.
  const channels = trpc.subscriptions.list.useQuery(undefined, {
    refetchOnMount: "always",
  });
  const rail = trpc.subscriptions.listSidebar.useQuery(
    { limit: CHANNEL_ROW_LIMIT },
    { refetchOnMount: "always" },
  );
  const feed = useSubscriptionFeed();
  const total = channels.data?.length;
  const openManage = () => setManageOpen(true);

  return (
    <div className="flex flex-col gap-9 pt-6 pb-10 lg:gap-11 lg:pt-9">
      <SubscriptionsHeader total={total} onManage={openManage} />

      {total === undefined ? (
        channels.isError ? (
          <FeedNotice
            title="Your subscriptions couldn't load."
            detail="The server didn't answer."
            retrying={channels.isFetching}
            onRetry={() => void channels.refetch()}
          />
        ) : (
          <SubscriptionsSkeleton />
        )
      ) : total === 0 ? (
        <NoSubscriptions />
      ) : (
        <>
          {rail.data && rail.data.length > 0 ? (
            <SubscriptionChannelsRail
              channels={rail.data}
              total={total}
              onShowAll={openManage}
            />
          ) : rail.isPending ? (
            <RailSkeleton title="Your channels" orientation="channel" />
          ) : null}
          <SubscriptionFeed feed={feed} />
        </>
      )}

      {manageOpen ? (
        <ManageChannelsSheet onClose={() => setManageOpen(false)} />
      ) : null}
    </div>
  );
}
