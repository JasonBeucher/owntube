"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { IconButton } from "@/components/ui/button";
import { IconClose } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/**
 * Modal panel on a native <dialog>: a bottom sheet on phones, a centered panel
 * from the tablet size. Focus is trapped and restored by the browser.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click only catches the backdrop; Escape closes through the cancel event
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-[18px] border-0 bg-surface p-0 text-fg backdrop:bg-black/60 sm:m-auto sm:max-w-lg sm:rounded-panel",
        "open:animate-rise",
        className,
      )}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-h2 font-bold">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm text-muted">{description}</p>
            ) : null}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose}>
            <IconClose />
          </IconButton>
        </header>
        <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>
  );
}
