import { SavedListSkeleton } from "@/components/library/saved-list-layout";

export default function WatchLaterLoading() {
  return (
    <>
      <output className="sr-only">Loading Watch later</output>
      <SavedListSkeleton />
    </>
  );
}
