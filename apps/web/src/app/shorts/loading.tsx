/** While the first page of shorts and its first plan load. */
export default function ShortsLoading() {
  return (
    <output
      aria-label="Loading shorts"
      className="fixed inset-x-0 top-0 bottom-[calc(57px+env(safe-area-inset-bottom))] grid place-items-center bg-bg md:bottom-0"
    >
      <span className="size-12 animate-spin rounded-full border-4 border-fg/20 border-t-fg" />
    </output>
  );
}
