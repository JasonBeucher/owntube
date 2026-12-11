"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import {
  formatUpdatedAt,
  formatVideoCount,
} from "@/components/library/library-format";
import { LibraryItemMenu } from "@/components/library/library-item-menu";
import {
  LibraryEmpty,
  LibraryError,
} from "@/components/library/library-states";
import {
  channelPart,
  LibraryRowsSkeleton,
  LibraryVideoRow,
  MetaLine,
  RowIndex,
} from "@/components/library/library-video-row";
import { PlaylistFormSheet } from "@/components/library/playlist-form-sheet";
import {
  SavedListLayout,
  SavedListSkeleton,
} from "@/components/library/saved-list-layout";
import {
  type PlaylistSummary,
  toQueueItem,
  usePlaylistItems,
  usePlaylists,
} from "@/components/library/use-library-data";
import { usePlayAll } from "@/components/library/use-play-all";
import { parseVideoLink } from "@/components/library/video-link";
import { Button } from "@/components/ui/button";
import { IconLibrary, IconPlay, IconWarning } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { trpc } from "@/trpc/react";

/**
 * Adds a video from a pasted YouTube or owntube link. Its title and channel
 * are looked up so the row reads well; when the video sources don't answer,
 * the video is added by its id alone.
 */
function AddByLink({
  playlist,
  videoIds,
}: {
  playlist: PlaylistSummary;
  videoIds: ReadonlySet<string>;
}) {
  const utils = trpc.useUtils();
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const addItem = trpc.playlists.addItem.useMutation();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const videoId = parseVideoLink(value);
    if (!videoId) {
      setError("Paste a YouTube link or an 11-character video ID.");
      return;
    }
    if (videoIds.has(videoId)) {
      setError("This video is already in the playlist.");
      return;
    }
    setPending(true);
    try {
      const detail = await utils.video.detail
        .fetch({ videoId })
        .catch(() => null);
      const result = await addItem.mutateAsync({
        playlistId: playlist.id,
        videoId,
        channelId: detail?.channelId || undefined,
        videoTitle: detail?.title.trim() || undefined,
        channelName: detail?.channelName?.trim() || undefined,
      });
      if (!result.ok) throw new Error("Playlist not found");
      setValue("");
      setError(null);
      toast(`Added to ${playlist.name}`);
      await Promise.all([
        utils.playlists.items.invalidate({ playlistId: playlist.id }),
        utils.playlists.list.invalidate(),
      ]);
    } catch {
      setError("Couldn't add the video. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <label htmlFor={inputId} className="sr-only">
        Add a video by link
      </label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder="Paste a YouTube link to add it"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <Button type="submit" disabled={pending || value.trim().length === 0}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-2 flex items-start gap-1.5 text-sm text-live"
        >
          <IconWarning size={16} className="mt-px shrink-0" />
          {error}
        </p>
      ) : null}
    </form>
  );
}

function PlaylistBody({ playlist }: { playlist: PlaylistSummary }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const playAll = usePlayAll();
  const { query, remove } = usePlaylistItems(playlist.id, playlist.name);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const rename = trpc.playlists.rename.useMutation({
    onSuccess: async () => {
      setEditing(false);
      toast("Playlist saved");
      await utils.playlists.list.invalidate();
    },
  });
  const deletePlaylist = trpc.playlists.remove.useMutation({
    onSuccess: () => {
      toast(`Deleted ${playlist.name}`);
      router.replace("/library");
      void utils.playlists.list.invalidate();
    },
  });

  const items = query.data?.items ?? [];
  const videoIds = new Set(items.map((item) => item.videoId));
  const facts = [
    formatVideoCount(query.data ? items.length : playlist.itemCount),
    formatUpdatedAt(playlist.updatedAt),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <SavedListLayout
      title={playlist.name}
      description={playlist.description}
      facts={facts}
      coverVideoId={items[0]?.videoId ?? null}
      actions={
        <>
          {items.length > 0 ? (
            <Button
              variant="primary"
              onClick={() => playAll(items.map(toQueueItem))}
            >
              <IconPlay size={18} />
              Play all
            </Button>
          ) : null}
          <Button onClick={() => setEditing(true)}>Edit</Button>
          <Button variant="ghost" onClick={() => setConfirmingDelete(true)}>
            Delete
          </Button>
        </>
      }
    >
      <AddByLink playlist={playlist} videoIds={videoIds} />
      {query.isPending ? (
        <LibraryRowsSkeleton count={Math.min(6, playlist.itemCount || 3)} />
      ) : query.isError && !query.data ? (
        <LibraryError
          message="This playlist's videos couldn't load."
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <LibraryEmpty icon={<IconLibrary />} title="This playlist is empty">
          Paste a link above, or pick Save to playlist in the ⋯ menu of any
          video.
        </LibraryEmpty>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {items.map((item, index) => (
            <LibraryVideoRow
              key={item.videoId}
              videoId={item.videoId}
              title={item.videoTitle}
              leading={<RowIndex value={index + 1} />}
              meta={
                <MetaLine
                  parts={[channelPart(item.channelId, item.channelName)]}
                />
              }
              actions={
                <LibraryItemMenu
                  video={{
                    videoId: item.videoId,
                    title: item.videoTitle ?? undefined,
                    channelId: item.channelId ?? undefined,
                    channelName: item.channelName ?? undefined,
                  }}
                  removeLabel="Remove from this playlist"
                  onRemove={() => void remove(item)}
                />
              }
            />
          ))}
        </ol>
      )}

      {editing ? (
        <PlaylistFormSheet
          title="Edit playlist"
          submitLabel="Save"
          pendingLabel="Saving…"
          initial={{
            name: playlist.name,
            description: playlist.description ?? "",
          }}
          pending={rename.isPending}
          error={rename.error ? "Couldn't save the playlist. Try again." : null}
          onSubmit={(draft) =>
            rename.mutate({
              playlistId: playlist.id,
              name: draft.name,
              description: draft.description || undefined,
            })
          }
          onClose={() => {
            setEditing(false);
            rename.reset();
          }}
        />
      ) : null}
      <Sheet
        open={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title={`Delete “${playlist.name}”?`}
        description="The playlist goes away for good. Its videos stay wherever else you saved them."
      >
        {deletePlaylist.isError ? (
          <p role="alert" className="pb-2 text-sm text-live">
            Couldn't delete the playlist. Try again.
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Button
            variant="secondary"
            onClick={() => setConfirmingDelete(false)}
            className="max-sm:flex-1"
          >
            Keep it
          </Button>
          <Button
            variant="danger"
            onClick={() => deletePlaylist.mutate({ playlistId: playlist.id })}
            disabled={deletePlaylist.isPending || deletePlaylist.isSuccess}
            className="max-sm:flex-1"
          >
            {deletePlaylist.isPending ? "Deleting…" : "Delete playlist"}
          </Button>
        </div>
      </Sheet>
    </SavedListLayout>
  );
}

/** One playlist: its videos in order, to play, trim, rename or delete. */
export function PlaylistView({ playlistId }: { playlistId: number }) {
  const playlists = usePlaylists();
  const playlist = playlists.data?.find((list) => list.id === playlistId);
  // Once deleted, the page keeps its last look while it leaves for /library.
  const [lastSeen, setLastSeen] = useState<PlaylistSummary | null>(null);
  if (playlist && playlist !== lastSeen) setLastSeen(playlist);

  if (playlists.isPending) return <SavedListSkeleton />;

  if (playlists.isError && !playlists.data) {
    return (
      <div className="gutter pt-6 pb-10 lg:pt-9">
        <LibraryError
          message="This playlist couldn't load."
          retrying={playlists.isFetching}
          onRetry={() => void playlists.refetch()}
        />
      </div>
    );
  }

  const shown = playlist ?? lastSeen;
  if (!shown) {
    return (
      <div className="gutter flex flex-col items-start gap-3 pt-10 pb-10">
        <h1 className="font-display text-h2 font-bold">
          This playlist doesn't exist
        </h1>
        <p className="text-md text-muted">
          It may have been deleted, or the link is wrong.
        </p>
        <Button asChild variant="primary" className="mt-2">
          <Link href="/library">Back to My owntube</Link>
        </Button>
      </div>
    );
  }

  return <PlaylistBody playlist={shown} />;
}
