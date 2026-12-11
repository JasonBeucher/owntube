"use client";

import Link from "next/link";
import { HistorySection } from "@/components/library/history-section";
import { PlaylistsSection } from "@/components/library/playlists-section";
import {
  formatSavedCount,
  usePlaylists,
  useWatchLater,
} from "@/components/library/use-library-data";
import { WatchLaterRail } from "@/components/library/watch-later-rail";
import { Button } from "@/components/ui/button";
import { IconSettings } from "@/components/ui/icons";

function accountInitial(email: string | null): string {
  const first = email?.trim().charAt(0);
  return first ? first.toUpperCase() : "?";
}

function LibraryHeader({
  email,
  watchLaterCount,
  playlistCount,
}: {
  email: string | null;
  watchLaterCount: string | null;
  playlistCount: number | null;
}) {
  const facts = [
    watchLaterCount !== null ? `${watchLaterCount} in Watch later` : null,
    playlistCount !== null
      ? `${playlistCount} ${playlistCount === 1 ? "playlist" : "playlists"}`
      : null,
    "everything stays on this server",
  ].filter(Boolean);

  return (
    <div className="gutter flex flex-wrap items-center gap-x-6 gap-y-4">
      <span
        aria-hidden="true"
        className="grid size-16 shrink-0 place-items-center rounded-panel bg-accent font-display text-[1.75rem] font-extrabold text-accent-fg sm:size-[88px] sm:rounded-[16px] sm:text-[2.5rem]"
      >
        {accountInitial(email)}
      </span>
      <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-1.5">
        <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
          My owntube
        </h1>
        <p className="text-md text-fg-2">{facts.join(" · ")}</p>
      </div>
      <Button asChild variant="secondary" className="max-sm:w-full">
        <Link href="/settings">
          <IconSettings size={18} />
          Settings
        </Link>
      </Button>
    </div>
  );
}

/**
 * My owntube: Watch later, playlists and history, with the Takeout import
 * beside the history.
 */
export function LibraryView({ email }: { email: string | null }) {
  const watchLater = useWatchLater();
  const playlists = usePlaylists();

  return (
    <div className="flex flex-col gap-10 pt-6 pb-10 md:gap-12 lg:pt-9">
      <LibraryHeader
        email={email}
        watchLaterCount={
          watchLater.query.data ? formatSavedCount(watchLater.query.data) : null
        }
        playlistCount={playlists.data?.length ?? null}
      />
      <WatchLaterRail watchLater={watchLater} />
      <PlaylistsSection playlists={playlists} />
      <HistorySection />
    </div>
  );
}
