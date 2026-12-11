import Link from "next/link";
import type { ReactNode } from "react";
import { LibraryRowsSkeleton } from "@/components/library/library-video-row";
import { IconChevronLeft, IconLibrary } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoThumbnailImage } from "@/components/ui/video-card";

function BackLink() {
  return (
    <Link
      href="/library"
      className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start pr-2 text-sm font-semibold text-muted hover:text-fg"
    >
      <IconChevronLeft size={18} />
      My owntube
    </Link>
  );
}

/**
 * A page for one list of saved videos (Watch later, a playlist): its cover,
 * name and actions in a column that stays in view on wide screens, the
 * videos beside it.
 */
export function SavedListLayout({
  title,
  description,
  facts,
  coverVideoId,
  actions,
  children,
}: {
  title: string;
  description?: string | null;
  facts?: string | null;
  coverVideoId: string | null;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="gutter flex flex-col gap-6 pt-3 pb-10 lg:flex-row lg:items-start lg:gap-10 lg:pt-6">
      <header className="flex flex-col gap-3 lg:sticky lg:top-24 lg:w-[340px] lg:shrink-0 xl:w-[380px]">
        <BackLink />
        <span className="relative hidden aspect-video overflow-hidden rounded-panel bg-raised lg:block">
          {coverVideoId ? (
            <VideoThumbnailImage
              videoId={coverVideoId}
              loading="eager"
              className="absolute inset-0"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-muted">
              <IconLibrary size={36} />
            </span>
          )}
        </span>
        <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] break-words lg:mt-2">
          {title}
        </h1>
        {description ? (
          <p className="text-md leading-relaxed whitespace-pre-line text-fg-2">
            {description}
          </p>
        ) : null}
        {facts ? <p className="text-sm text-muted">{facts}</p> : null}
        {actions ? (
          <div className="mt-1 flex flex-wrap gap-2.5">{actions}</div>
        ) : null}
      </header>
      <div className="flex min-w-0 flex-1 flex-col gap-4 lg:pt-14">
        {children}
      </div>
    </div>
  );
}

/** The page's place while the list's name and videos load. */
export function SavedListSkeleton() {
  return (
    <div className="gutter flex flex-col gap-6 pt-3 pb-10 lg:flex-row lg:items-start lg:gap-10 lg:pt-6">
      <div className="flex flex-col gap-3 lg:w-[340px] lg:shrink-0 xl:w-[380px]">
        <BackLink />
        <Skeleton className="hidden aspect-video rounded-panel lg:block" />
        <Skeleton className="h-9 w-56 lg:mt-2" />
        <Skeleton className="h-4 w-32 rounded-badge" />
        <Skeleton className="mt-1 h-11 w-32" />
      </div>
      <div className="min-w-0 flex-1 lg:pt-14">
        <LibraryRowsSkeleton count={5} />
      </div>
    </div>
  );
}
