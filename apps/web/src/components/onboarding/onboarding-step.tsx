import type { ReactNode, Ref } from "react";
import { FormAlert } from "@/components/ui/field";

/** Title of the current setup step; it takes focus when the step changes. */
export function StepHeader({
  title,
  description,
  headingRef,
  icon,
}: {
  title: ReactNode;
  description: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  icon?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      {icon}
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-display text-[2rem] leading-[1.1] font-extrabold tracking-[-0.02em] outline-none md:text-h1"
      >
        {title}
      </h1>
      <p className="max-w-[60ch] text-lg text-fg-2">{description}</p>
    </header>
  );
}

/** Bottom row of a step, with the step's failure just above the buttons. */
export function StepActions({
  error,
  children,
}: {
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-t border-line pt-6">
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
