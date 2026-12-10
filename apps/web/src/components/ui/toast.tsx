"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { IconButton } from "@/components/ui/button";
import { IconClose } from "@/components/ui/icons";

type Toast = {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
};

type ToastStore = {
  toasts: Toast[];
  push: (message: string, action?: Toast["action"]) => void;
  dismiss: (id: number) => void;
};

let nextToastId = 1;

const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (message, action) =>
    set((state) => ({
      // Only the latest few stay on screen; older ones are dropped.
      toasts: [
        ...state.toasts.slice(-2),
        { id: nextToastId++, message, action },
      ],
    })),
  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

/** Short confirmation ("Added to Watch later"), optionally with an undo-style action. */
export function toast(message: string, action?: Toast["action"]) {
  useToastStore.getState().push(message, action);
}

const TOAST_DURATION_MS = 4500;

function ToastItem({ item }: { item: Toast }) {
  const dismiss = useToastStore((state) => state.dismiss);
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(item.id), TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [dismiss, item.id]);

  return (
    <div className="pointer-events-auto flex min-h-12 items-center gap-3 rounded-panel bg-inverse py-1 pr-1 pl-4 text-md font-medium text-inverse-fg shadow-float animate-rise">
      <span className="min-w-0 flex-1">{item.message}</span>
      {item.action ? (
        <button
          type="button"
          onClick={() => {
            item.action?.onClick();
            dismiss(item.id);
          }}
          className="h-10 rounded-card px-3 font-bold text-accent hover:bg-black/5"
        >
          {item.action.label}
        </button>
      ) : null}
      <IconButton
        label="Dismiss"
        size="sm"
        className="text-inverse-fg hover:bg-black/10"
        onClick={() => dismiss(item.id)}
      >
        <IconClose />
      </IconButton>
    </div>
  );
}

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      {toasts.map((item) => (
        <div key={item.id} className="w-full max-w-md">
          <ToastItem item={item} />
        </div>
      ))}
    </div>
  );
}
