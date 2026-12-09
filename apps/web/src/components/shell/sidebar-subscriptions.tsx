"use client";

import Link from "next/link";
import { ChannelAvatarCircle } from "@/components/videos/channel-avatar-circle";
import { trpc } from "@/trpc/react";

type Props = {
  enabled: boolean;
};

export function SidebarSubscriptions({ enabled }: Props) {
  const { data, isLoading } = trpc.subscriptions.listSidebar.useQuery(
    { limit: 24 },
    {
      enabled,
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    },
  );

  if (!enabled) return null;

  if (isLoading) {
    return (
      <div className="py-1 text-xs text-[hsl(var(--muted-foreground))]">
        Loading…
      </div>
    );
  }

  const rows = data ?? [];
  if (rows.length === 0) {
    return (
      <p className="text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
        Subscribe on channel pages — channels appear here.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="-mx-1 max-h-[min(52vh,22rem)] min-h-0 overflow-y-auto overscroll-contain px-1">
        {rows.map((s) => {
          const label = s.channelName || s.channelId;
          return (
            <Link
              key={s.channelId}
              href={`/channel/${encodeURIComponent(s.channelId)}`}
              className="flex w-full items-center gap-3 py-1.5 text-left text-sm text-[hsl(var(--muted-foreground))] transition-colors hover:text-[hsl(var(--foreground))]"
            >
              <ChannelAvatarCircle
                imageUrl={s.avatarUrl ?? undefined}
                label={label}
                size="sm"
              />
              <span className="min-w-0 flex-1 truncate">{label}</span>
            </Link>
          );
        })}
      </div>
      <Link
        href="/subscriptions/channels"
        className="text-xs font-medium text-[hsl(var(--foreground))] underline decoration-[hsl(var(--border))] underline-offset-4 hover:decoration-current"
      >
        View all channels
      </Link>
    </div>
  );
}
