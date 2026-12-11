import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

/** Sections sit under the sticky header, plus the section strip below the desktop size. */
export const SECTION_SCROLL_MARGIN =
  "scroll-mt-[132px] md:scroll-mt-[148px] lg:scroll-mt-[104px]";

export function SettingsSection({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("flex flex-col gap-4", SECTION_SCROLL_MARGIN)}
    >
      <div className="flex flex-col gap-1.5">
        <h2
          id={`${id}-title`}
          // Focused by the section nav so keyboard users continue from here.
          tabIndex={-1}
          className="font-display text-[1.625rem] leading-tight font-extrabold tracking-[-0.01em] focus:outline-none"
        >
          {title}
        </h2>
        {intro ? (
          <p className="max-w-[68ch] text-md leading-relaxed text-fg-2">
            {intro}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function SettingsCard({
  title,
  children,
  className,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3.5 rounded-panel bg-surface p-5 sm:p-[22px]",
        className,
      )}
    >
      {title ? <h3 className="text-md font-semibold">{title}</h3> : null}
      {children}
    </div>
  );
}

export type SettingRowIds = {
  labelId: string;
  descriptionId: string | undefined;
};

/**
 * A label and its control on one line, wrapping under each other on
 * narrow screens. Rows after the first are separated by a rule.
 */
export function SettingRow({
  label,
  description,
  control,
  wide = false,
}: {
  label: ReactNode;
  description?: ReactNode;
  /** Receives the ids to wire as `aria-labelledby` / `aria-describedby`. */
  control: (ids: SettingRowIds) => ReactNode;
  /** The control takes the full width on phones (selects, buttons). */
  wide?: boolean;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-3.5 first:border-t-0 first:pt-0">
      <div className="min-w-0 flex-[1_1_16rem]">
        <p id={labelId} className="text-md font-medium">
          {label}
        </p>
        {description ? (
          <p
            id={descriptionId}
            className="mt-0.5 text-sm leading-relaxed text-muted"
          >
            {description}
          </p>
        ) : null}
      </div>
      <div className={cn("flex shrink-0", wide && "max-sm:w-full")}>
        {control({
          labelId,
          descriptionId: description ? descriptionId : undefined,
        })}
      </div>
    </div>
  );
}
