import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="gutter w-full max-w-[1240px] pt-6 pb-10 lg:pt-9">
      <output className="sr-only">Loading settings</output>
      <Skeleton className="h-10 w-44 lg:h-12" />
      <div className="mt-4 lg:mt-8 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
        <div className="no-scrollbar flex gap-2 overflow-hidden py-2.5 lg:flex-col lg:gap-1 lg:py-0">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton
              key={index}
              className="h-9 w-28 shrink-0 rounded-full lg:h-11 lg:w-full lg:rounded-card"
            />
          ))}
        </div>
        <div className="mt-6 flex max-w-[860px] flex-col gap-11 lg:mt-0">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-col gap-4">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-4 w-full max-w-md" />
              <Skeleton className="h-44 w-full rounded-panel" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
