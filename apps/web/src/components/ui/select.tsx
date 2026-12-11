import { forwardRef, type SelectHTMLAttributes } from "react";
import { IconChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** Native select with the app's field look; the browser keeps its own option list. */
export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        ref={ref}
        className="h-11 w-full min-w-0 appearance-none truncate rounded-card bg-raised py-0 pr-10 pl-3.5 text-md font-medium text-fg transition-colors hover:bg-raised-hover disabled:opacity-50"
        {...props}
      >
        {children}
      </select>
      <IconChevronDown
        size={18}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
      />
    </span>
  );
});
