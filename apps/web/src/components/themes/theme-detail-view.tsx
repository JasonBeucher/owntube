"use client";

import Link from "next/link";
import { ChannelAvatar } from "@/components/channels/channel-avatar";
import { HomeMoreGrid } from "@/components/home/home-more-grid";
import { useThemesRefresh } from "@/components/themes/themes-view";
import { Badge } from "@/components/ui/badge";
import { IconChevronLeft } from "@/components/ui/icons";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { VideoCardSkeleton } from "@/components/ui/video-card";
import { trpc } from "@/trpc/react";

const LOADING_KEYS = ["a", "b", "c", "d", "e", "f"] as const;
const OTHER_VALUE = "other";
const NONE_VALUE = "none";

type ThemeChoice = { id: number; name: string };

type ThemeChannel = {
  channelId: string;
  name: string;
  avatarUrl: string | null;
  views: number;
  themeId: number | null;
  secondaryThemeId: number | null;
  source: "ai" | "user" | null;
  role: "primary" | "secondary";
};

function toThemeId(value: string): number | null {
  return value === OTHER_VALUE || value === NONE_VALUE ? null : Number(value);
}

/** A channel with its main and second theme, each changeable in place. */
function ChannelThemeRow({
  channel,
  themes,
}: {
  channel: ThemeChannel;
  themes: readonly ThemeChoice[];
}) {
  const refresh = useThemesRefresh();
  const setTheme = trpc.themes.setChannelTheme.useMutation({
    onSuccess: refresh,
    onError: (error) => toast(error.message),
  });
  const nameOf = (themeId: number | null) =>
    themes.find((theme) => theme.id === themeId)?.name ?? "Other";

  function place(themeId: number | null, secondaryThemeId: number | null) {
    const previous = {
      themeId: channel.themeId,
      secondaryThemeId: channel.secondaryThemeId,
    };
    setTheme.mutate(
      { channelId: channel.channelId, themeId, secondaryThemeId },
      {
        onSuccess: () =>
          toast(`${channel.name} moved to ${nameOf(themeId)}`, {
            label: "Undo",
            onClick: () =>
              setTheme.mutate({ channelId: channel.channelId, ...previous }),
          }),
      },
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3 first:border-t-0">
      <Link
        href={`/channel/${encodeURIComponent(channel.channelId)}`}
        className="-mx-2 flex min-w-0 flex-[1_1_14rem] items-center gap-3 rounded-card px-2 py-1 transition-colors hover:bg-raised"
      >
        <ChannelAvatar
          channelId={channel.channelId}
          name={channel.name}
          avatarUrl={channel.avatarUrl}
          loading="lazy"
          className="size-10 text-sm"
        />
        <span className="min-w-0">
          <span className="block truncate text-md font-semibold">
            {channel.name}
          </span>
          <span className="block text-sm text-muted">
            {channel.views > 0
              ? `${channel.views} video${channel.views === 1 ? "" : "s"} watched`
              : "Not watched yet"}
            {channel.source === null ? " · not sorted yet" : ""}
            {channel.source === "user" ? " · placed by you" : ""}
          </span>
        </span>
      </Link>
      {channel.role === "secondary" ? <Badge>In part</Badge> : null}
      <div className="flex w-full gap-2 sm:w-auto">
        <Select
          aria-label={`Theme of ${channel.name}`}
          className="min-w-0 flex-1 sm:w-48"
          value={channel.themeId ?? OTHER_VALUE}
          disabled={setTheme.isPending}
          onChange={(event) => {
            const themeId = toThemeId(event.currentTarget.value);
            place(
              themeId,
              channel.secondaryThemeId === themeId
                ? null
                : channel.secondaryThemeId,
            );
          }}
        >
          {themes.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
          <option value={OTHER_VALUE}>Other</option>
        </Select>
        <Select
          aria-label={`Second theme of ${channel.name}`}
          className="min-w-0 flex-1 sm:w-48"
          value={channel.secondaryThemeId ?? NONE_VALUE}
          disabled={setTheme.isPending || channel.themeId === null}
          onChange={(event) =>
            place(channel.themeId, toThemeId(event.currentTarget.value))
          }
        >
          <option value={NONE_VALUE}>No second theme</option>
          {themes
            .filter((theme) => theme.id !== channel.themeId)
            .map((theme) => (
              <option key={theme.id} value={theme.id}>
                {theme.name}
              </option>
            ))}
        </Select>
      </div>
    </li>
  );
}

function ThemeChannels({ themeId }: { themeId: number | null }) {
  const channels = trpc.themes.channels.useQuery({ themeId });
  const list = trpc.themes.list.useQuery();
  const themes = [...(list.data?.themes ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, "fr"),
  );

  return (
    <section aria-labelledby="theme-channels-title" className="gutter">
      <h2
        id="theme-channels-title"
        className="mb-3.5 font-display text-h2 font-bold"
      >
        Channels
        {channels.data ? (
          <span className="ml-2 text-lg font-semibold text-muted">
            {channels.data.length}
          </span>
        ) : null}
      </h2>
      {channels.isPending || list.isPending ? (
        <ul className="flex flex-col gap-3">
          {LOADING_KEYS.map((key) => (
            <li key={key}>
              <Skeleton className="h-14" />
            </li>
          ))}
        </ul>
      ) : channels.isError ? (
        <p className="text-md text-muted">These channels couldn't load.</p>
      ) : channels.data.length === 0 ? (
        <p className="text-md text-muted">No channel in this theme.</p>
      ) : (
        <ul className="rounded-panel bg-surface px-5">
          {channels.data.map((channel) => (
            <ChannelThemeRow
              key={channel.channelId}
              channel={channel}
              themes={themes}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function BackLink() {
  return (
    <Link
      href="/themes"
      className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"
    >
      <IconChevronLeft size={16} />
      Themes
    </Link>
  );
}

function ThemeVideos({ themeId }: { themeId: number }) {
  const feed = trpc.themes.themeFeed.useQuery({ themeId });

  return (
    <>
      <header className="gutter flex flex-col gap-1.5">
        <BackLink />
        {feed.data ? (
          <>
            <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
              {feed.data.theme.name}
            </h1>
            {feed.data.theme.description ? (
              <p className="max-w-2xl text-md text-muted">
                {feed.data.theme.description}
              </p>
            ) : null}
          </>
        ) : feed.isError ? (
          <h1 className="font-display text-h1 font-bold">
            {feed.error.data?.code === "NOT_FOUND"
              ? "This theme no longer exists"
              : "This theme couldn't load"}
          </h1>
        ) : (
          <Skeleton className="h-10 w-64 max-w-full" />
        )}
      </header>
      {feed.isPending ? (
        <div className="gutter grid grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))] gap-x-3 gap-y-8">
          {LOADING_KEYS.map((key) => (
            <VideoCardSkeleton key={key} />
          ))}
        </div>
      ) : feed.data && feed.data.videos.length > 0 ? (
        <HomeMoreGrid
          title="Latest videos"
          videos={feed.data.videos}
          signedIn
          recommended={false}
          hasNextPage={false}
          isFetchingNextPage={false}
          isFetching={feed.isFetching}
          fetchNextPage={() => undefined}
        />
      ) : feed.data ? (
        <p className="gutter text-md text-muted">
          No new videos from these channels.
        </p>
      ) : null}
    </>
  );
}

/** A theme's latest videos and its channels; `other` lists the rest. */
export function ThemeDetailView({ themeId }: { themeId: number | "other" }) {
  return (
    <div className="flex flex-col gap-9 pt-6 pb-10 lg:pt-9">
      {themeId === "other" ? (
        <header className="gutter flex flex-col gap-1.5">
          <BackLink />
          <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
            Other
          </h1>
          <p className="max-w-2xl text-md text-muted">
            Channels your local AI couldn't place, or hasn't looked at yet. Pick
            a theme for any of them.
          </p>
        </header>
      ) : (
        <ThemeVideos themeId={themeId} />
      )}
      <ThemeChannels themeId={themeId === "other" ? null : themeId} />
    </div>
  );
}
