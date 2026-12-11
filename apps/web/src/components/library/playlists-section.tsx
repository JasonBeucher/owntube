"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatVideoCount,
  playlistHref,
} from "@/components/library/library-format";
import {
  LibraryEmpty,
  LibraryError,
} from "@/components/library/library-states";
import { PlaylistFormSheet } from "@/components/library/playlist-form-sheet";
import type {
  PlaylistSummary,
  usePlaylists,
} from "@/components/library/use-library-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconLibrary, IconPlus } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { VideoThumbnailImage } from "@/components/ui/video-card";
import { trpc } from "@/trpc/react";

const GRID =
  "grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-x-4";

/**
 * A playlist's cover: its first video's still over two edges hinting at the
 * stack behind it, with the count in the corner.
 */
function PlaylistCover({
  videoId,
  count,
}: {
  videoId: string | null;
  count: number;
}) {
  return (
    <span className="card-lift relative block pt-3">
      <span
        aria-hidden="true"
        className="absolute inset-x-4 top-0 h-5 rounded-t-card bg-raised"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-2 top-1.5 h-5 rounded-t-card bg-raised-hover"
      />
      <span className="relative block aspect-video overflow-hidden rounded-card bg-raised">
        {videoId ? (
          <VideoThumbnailImage videoId={videoId} className="absolute inset-0" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-muted">
            <IconLibrary size={28} />
          </span>
        )}
        <Badge variant="overlay" className="absolute right-2 bottom-2">
          {formatVideoCount(count)}
        </Badge>
      </span>
    </span>
  );
}

export function PlaylistsSection({
  playlists,
}: {
  playlists: ReturnType<typeof usePlaylists>;
}) {
  const utils = trpc.useUtils();
  const [creating, setCreating] = useState(false);
  const create = trpc.playlists.create.useMutation({
    onSuccess: async (_result, input) => {
      setCreating(false);
      toast(`Created ${input.name}`);
      await utils.playlists.list.invalidate();
    },
  });

  // The first video of each playlist, for its cover. Lists are local, so
  // these are quick reads; the detail page reuses them.
  const withVideos = (playlists.data ?? []).filter(
    (playlist) => playlist.itemCount > 0,
  );
  const items = trpc.useQueries((t) =>
    withVideos.map((playlist) =>
      t.playlists.items({ playlistId: playlist.id }, { staleTime: 0 }),
    ),
  );
  const coverOf = new Map<number, string>();
  withVideos.forEach((playlist, index) => {
    const first = items[index]?.data?.items[0];
    if (first) coverOf.set(playlist.id, first.videoId);
  });

  const newButton = (
    <Button size="sm" onClick={() => setCreating(true)}>
      <IconPlus size={16} />
      New playlist
    </Button>
  );

  return (
    <section
      aria-labelledby="playlists-title"
      className="gutter flex flex-col gap-3.5"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="playlists-title" className="font-display text-h2 font-bold">
          Playlists
          {playlists.data && playlists.data.length > 0 ? (
            <span className="ml-2 font-semibold text-muted">
              {playlists.data.length}
            </span>
          ) : null}
        </h2>
        {playlists.data && playlists.data.length > 0 ? (
          <div className="ml-auto">{newButton}</div>
        ) : null}
      </div>

      {playlists.isPending ? (
        <div aria-busy="true" className={GRID}>
          {["a", "b", "c", "d"].map((key) => (
            <div key={key} className="flex flex-col gap-2.5 pt-3">
              <Skeleton className="aspect-video" />
              <Skeleton className="h-4 w-3/5 rounded-badge" />
            </div>
          ))}
        </div>
      ) : playlists.isError ? (
        <LibraryError
          message="Your playlists couldn't load."
          retrying={playlists.isFetching}
          onRetry={() => void playlists.refetch()}
        />
      ) : playlists.data.length === 0 ? (
        <LibraryEmpty
          icon={<IconLibrary />}
          title="No playlists yet"
          action={newButton}
        >
          Make one here, or from Save to playlist in the ⋯ menu of a video.
        </LibraryEmpty>
      ) : (
        <ul className={GRID}>
          {playlists.data.map((playlist: PlaylistSummary) => (
            <li key={playlist.id}>
              <Link
                href={playlistHref(playlist.id)}
                className="flex flex-col gap-2.5 rounded-card outline-offset-4"
              >
                <PlaylistCover
                  videoId={coverOf.get(playlist.id) ?? null}
                  count={playlist.itemCount}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="clamp-2 text-md leading-snug font-semibold">
                    {playlist.name}
                  </span>
                  {playlist.description ? (
                    <span className="truncate text-sm text-muted">
                      {playlist.description}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating ? (
        <PlaylistFormSheet
          title="New playlist"
          submitLabel="Create"
          pendingLabel="Creating…"
          pending={create.isPending}
          error={
            create.error ? "Couldn't create the playlist. Try again." : null
          }
          onSubmit={(draft) =>
            create.mutate({
              name: draft.name,
              description: draft.description || undefined,
            })
          }
          onClose={() => {
            setCreating(false);
            create.reset();
          }}
        />
      ) : null}
    </section>
  );
}
