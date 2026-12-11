import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** On/off toggle that applies at once; label it with `aria-labelledby` or `aria-label`. */
export function Switch({
  checked,
  onCheckedChange,
  className,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-[3px] transition-colors disabled:opacity-50",
        checked ? "bg-accent" : "bg-outline",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-[22px] rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.3)] transition-transform duration-150",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}
