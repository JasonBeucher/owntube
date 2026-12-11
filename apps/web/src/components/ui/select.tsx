import { forwardRef, type SelectHTMLAttributes } from "react";
import { IconChevronDown } from "@/components/ui/icons";
import { fieldControlClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const LOOKS = {
  /** On its own, in a settings row. */
  filled:
    "h-11 w-full min-w-0 truncate rounded-card bg-raised py-0 pl-3.5 text-md font-medium text-fg transition-colors hover:bg-raised-hover disabled:opacity-50",
  /** In a form, matching the text fields around it. */
  field: fieldControlClass,
};

export type SelectLook = keyof typeof LOOKS;

/**
 * Native select with the app's look; the browser keeps its own option list.
 * `className` sizes the wrapper.
 */
export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { look?: SelectLook }
>(function Select({ className, children, look = "filled", ...props }, ref) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        ref={ref}
        className={cn(LOOKS[look], "appearance-none pr-10")}
        {...props}
      >
        {children}
      </select>
      <IconChevronDown
        size={18}
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted"
      />
    </span>
  );
});
