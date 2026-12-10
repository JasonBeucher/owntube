import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-card font-semibold transition-colors disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** The one main action of a screen ("Play"). */
        primary: "bg-inverse text-inverse-fg hover:opacity-90",
        secondary: "bg-raised text-fg hover:bg-raised-hover",
        /** Over artwork or video. */
        glass: "glass-light text-white hover:bg-white/25",
        outline: "border border-outline bg-transparent text-fg hover:bg-raised",
        ghost: "bg-transparent text-fg hover:bg-raised",
        accent: "bg-accent text-accent-fg hover:opacity-90",
        danger: "bg-live text-white hover:opacity-90",
      },
      size: {
        sm: "h-9 px-3.5 text-sm",
        md: "h-11 px-[18px] text-md",
        lg: "h-12 px-6 text-lg",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Render the single child (a link) with the button styles. */
    asChild?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant, size, asChild = false, type, ...props },
    ref,
  ) {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);

export const iconButtonVariants = cva(
  "inline-flex shrink-0 items-center justify-center transition-colors disabled:opacity-40",
  {
    variants: {
      variant: {
        ghost: "bg-transparent text-fg hover:bg-raised",
        secondary: "bg-raised text-fg hover:bg-raised-hover",
        glass: "glass-light text-white hover:bg-white/25",
        overlay: "glass text-white hover:bg-black/60",
      },
      size: {
        sm: "size-9 [&_svg]:size-[18px]",
        md: "size-11 [&_svg]:size-5",
        lg: "size-14 [&_svg]:size-6",
      },
      shape: {
        round: "rounded-full",
        square: "rounded-card",
      },
    },
    defaultVariants: { variant: "ghost", size: "md", shape: "round" },
  },
);

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label"
> &
  VariantProps<typeof iconButtonVariants> & {
    /** Icon-only buttons always need an accessible name. */
    label: string;
    asChild?: boolean;
  };

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { className, variant, size, shape, label, asChild = false, type, ...props },
    ref,
  ) {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        aria-label={label}
        title={label}
        className={cn(iconButtonVariants({ variant, size, shape }), className)}
        {...props}
      />
    );
  },
);
