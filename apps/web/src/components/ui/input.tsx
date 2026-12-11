import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * The recessed well shared by text fields and form selects: it reads on the
 * page background and inside a surface panel. `aria-invalid` turns its
 * border to the error colour.
 */
export const fieldControlClass =
  "h-11 w-full min-w-0 rounded-card border border-outline bg-bg px-3.5 text-md text-fg transition-colors placeholder:text-muted hover:border-muted disabled:opacity-50 aria-invalid:border-live";

/** Single-line text field. */
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, type = "text", ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(fieldControlClass, className)}
      {...props}
    />
  );
});
