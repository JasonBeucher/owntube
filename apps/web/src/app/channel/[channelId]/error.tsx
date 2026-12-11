"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { useRouteErrorRetry } from "@/hooks/use-route-error-retry";

/** When the channel's details didn't arrive: no source answered, or no such channel. */
export default function ChannelError({ reset }: { reset: () => void }) {
  const { retry, isRetrying } = useRouteErrorRetry(reset);
  return (
    <div className="gutter flex flex-col items-center gap-3 pt-32 pb-16 text-center md:pt-44">
      <IconWarning size={32} className="text-warn" />
      <h1 className="font-display text-h2 font-bold md:text-[1.75rem]">
        This channel didn't load
      </h1>
      <p className="max-w-md text-md text-muted">
        The video sources may be slow or unreachable, or the channel may no
        longer exist.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        <Button variant="primary" onClick={retry} disabled={isRetrying}>
          {isRetrying ? "Retrying…" : "Try again"}
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}
