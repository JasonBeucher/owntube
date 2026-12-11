"use client";

import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconPlaylistAdd } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/trpc/react";

/** Picks a playlist for a video, or creates one with the video in it. */
export function PlaylistSheet({
  videoTitle,
  pending,
  onAdd,
  onCreate,
  onClose,
}: {
  videoTitle?: string;
  pending: boolean;
  onAdd: (playlist: { id: number; name: string }) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const playlists = trpc.playlists.list.useQuery();
  const [name, setName] = useState("");
  const inputId = useId();

  async function add(playlist: { id: number; name: string }) {
    await onAdd(playlist);
    onClose();
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await onCreate(trimmed);
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Save to playlist"
      description={videoTitle}
    >
      {playlists.isPending ? (
        <div className="flex flex-col gap-2 py-1">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : playlists.data && playlists.data.length > 0 ? (
        <ul className="-mx-2 flex flex-col">
          {playlists.data.map((playlist) => (
            <li key={playlist.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => void add(playlist)}
                className="flex min-h-12 w-full items-center gap-3 rounded-card px-2 text-left hover:bg-raised disabled:opacity-50"
              >
                <IconPlaylistAdd className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {playlist.name}
                </span>
                <span className="text-sm text-muted tabular-nums">
                  {playlist.itemCount}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-muted">
          {playlists.isError
            ? "Your playlists couldn't load."
            : "You have no playlists yet."}
        </p>
      )}
      <form
        onSubmit={(event) => void create(event)}
        className="mt-4 flex gap-2 border-t border-line pt-4"
      >
        <label htmlFor={inputId} className="sr-only">
          New playlist name
        </label>
        <input
          id={inputId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          placeholder="New playlist"
          className="h-11 min-w-0 flex-1 rounded-card border border-line bg-bg px-3 text-md text-fg placeholder:text-muted focus-visible:border-accent"
        />
        <Button
          type="submit"
          variant="primary"
          disabled={pending || name.trim().length === 0}
        >
          Create
        </Button>
      </form>
    </Sheet>
  );
}
