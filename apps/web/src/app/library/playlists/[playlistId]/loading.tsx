import { SavedListSkeleton } from "@/components/library/saved-list-layout";

export default function PlaylistLoading() {
  return (
    <>
      <output className="sr-only">Loading the playlist</output>
      <SavedListSkeleton />
    </>
  );
}
