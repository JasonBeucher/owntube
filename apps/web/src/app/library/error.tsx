"use client";

import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { useRouteErrorRetry } from "@/hooks/use-route-error-retry";

export default function LibraryError({ reset }: { reset: () => void }) {
  const { retry, isRetrying } = useRouteErrorRetry(reset);
  return (
    <div className="gutter flex w-full flex-col items-start gap-4 pt-6 pb-10 lg:pt-9">
      <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
        My owntube
      </h1>
      <div className="flex w-full max-w-[640px] flex-col items-start gap-3 rounded-panel bg-surface p-5 sm:p-[22px]">
        <IconWarning size={24} className="text-warn" />
        <p className="text-md font-semibold">This page didn't load.</p>
        <p className="text-sm text-muted">
          The server didn't answer. Your saved videos and history are safe.
        </p>
        <Button variant="primary" onClick={retry} disabled={isRetrying}>
          {isRetrying ? "Retrying…" : "Try again"}
        </Button>
      </div>
    </div>
  );
}
