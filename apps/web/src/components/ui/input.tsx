import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Single-line text field; `aria-invalid` turns its border to the error colour. */
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, type, ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type ?? "text"}
      className={cn(
        "h-11 w-full min-w-0 rounded-card border border-line bg-bg px-3.5 text-md text-fg transition-colors placeholder:text-muted hover:border-outline focus-visible:border-accent disabled:opacity-50 aria-invalid:border-live",
        className,
      )}
      {...props}
    />
  );
});
