import { Skeleton } from "@/components/ui/skeleton";

const RESULT_SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

/** Placeholder with the layout of `SearchResults`: summary bar, sort row, video grid. */
export function SearchResultsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-3">
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-6 w-64" />
      </div>
      <section className="space-y-3">
        <Skeleton className="h-6 w-24" />
        <ul className="ot-video-grid" aria-hidden>
          {RESULT_SKELETON_KEYS.map((key) => (
            <li key={key} className="space-y-3.5">
              <Skeleton className="aspect-video w-full rounded-[var(--radius-card)]" />
              <div className="space-y-2 pr-8">
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3.5 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <span className="sr-only">Searching…</span>
    </div>
  );
}
