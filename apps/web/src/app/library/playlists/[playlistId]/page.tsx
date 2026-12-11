import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaylistView } from "@/components/library/playlist-view";
import { createCaller } from "@/server/trpc/caller";
import { getViewer, requireViewer } from "@/server/viewer";

type PlaylistPageProps = { params: Promise<{ playlistId: string }> };

function parsePlaylistId(raw: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) ? id : null;
}

export async function generateMetadata({
  params,
}: PlaylistPageProps): Promise<Metadata> {
  const playlistId = parsePlaylistId((await params).playlistId);
  if (playlistId === null || !(await getViewer())) return { title: "Playlist" };
  const caller = await createCaller();
  const playlists = await caller.playlists.list();
  const playlist = playlists.find((list) => list.id === playlistId);
  return { title: playlist?.name ?? "Playlist" };
}

export default async function PlaylistPage({ params }: PlaylistPageProps) {
  const { playlistId: raw } = await params;
  await requireViewer(`/library/playlists/${encodeURIComponent(raw)}`);
  const playlistId = parsePlaylistId(raw);
  if (playlistId === null) notFound();
  return <PlaylistView playlistId={playlistId} />;
}
