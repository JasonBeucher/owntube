import { LibrarySkeleton } from "@/components/library/library-skeleton";

// The (overview) group keeps this skeleton to /library itself: the saved
// lists under it have their own.
export default function LibraryLoading() {
  return (
    <>
      <output className="sr-only">Loading My owntube</output>
      <LibrarySkeleton />
    </>
  );
}
