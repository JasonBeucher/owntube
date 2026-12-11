import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** What a list says when it has nothing yet, and how to fill it. */
export function LibraryEmpty({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-2 rounded-panel border border-dashed border-line px-5 py-6 sm:flex-row sm:items-center sm:gap-4",
        className,
      )}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-raised text-muted">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-md font-semibold">{title}</p>
        <p className="text-sm text-muted">{children}</p>
      </div>
      {action ? <div className="mt-2 shrink-0 sm:mt-0">{action}</div> : null}
    </div>
  );
}

/** A list that failed to load, with a way to try again. */
export function LibraryError({
  message,
  retrying,
  onRetry,
}: {
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-panel bg-surface px-5 py-4"
    >
      <IconWarning className="shrink-0 text-warn" />
      <p className="min-w-0 flex-1 text-md">
        {message} <span className="text-muted">The server didn't answer.</span>
      </p>
      <Button size="sm" onClick={onRetry} disabled={retrying}>
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </div>
  );
}
