import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1 rounded-badge px-1.5 py-0.5 text-xs font-bold leading-none tracking-[0.04em]",
  {
    variants: {
      variant: {
        /** New and series markers. */
        new: "bg-badge text-badge-fg uppercase",
        live: "bg-live text-white uppercase",
        /** Duration and quality over a thumbnail. */
        overlay:
          "bg-[rgb(var(--scrim)/0.82)] font-semibold tracking-normal text-white",
        outline: "border border-outline font-semibold text-fg-2",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
