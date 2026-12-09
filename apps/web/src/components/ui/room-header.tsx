import type { ReactNode } from "react";

type RoomHeaderProps = {
  /** Section number, shown as a small pixel index ("01"). */
  number: number;
  title: string;
  /** Right end of the header: a count or a link. */
  aside?: ReactNode;
  /** One line introducing the section. */
  intro?: ReactNode;
  id?: string;
};

export function RoomHeader({
  number,
  title,
  aside,
  intro,
  id,
}: RoomHeaderProps) {
  return (
    <header className="mb-8">
      <div className="flex items-end gap-4">
        <span
          className="font-pixel text-sm tabular-nums text-[hsl(var(--muted-foreground))]"
          aria-hidden
        >
          {String(number).padStart(2, "0")}
        </span>
        <h2
          id={id}
          className="min-w-0 flex-1 truncate text-[1.75rem] font-bold leading-[1.2] tracking-[-0.03em]"
        >
          {title}
        </h2>
        {aside ? (
          <div className="shrink-0 text-xs text-[hsl(var(--muted-foreground))]">
            {aside}
          </div>
        ) : null}
      </div>
      <div className="ot-sky-steps mt-4 h-2 w-full" aria-hidden />
      {intro ? (
        <p className="mt-3 max-w-[70ch] text-sm leading-normal text-[hsl(var(--muted-foreground))]">
          {intro}
        </p>
      ) : null}
    </header>
  );
}
