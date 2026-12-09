"use client";

import { useState } from "react";
import {
  readWatchQueue,
  writeWatchQueue,
} from "@/components/player/watch-queue";
import { Button } from "@/components/ui/button";

type AddToQueueButtonProps = {
  href: string;
  title: string;
};

export function AddToQueueButton({ href, title }: AddToQueueButtonProps) {
  const [added, setAdded] = useState(false);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-7 px-2 text-[11px] text-[hsl(var(--muted-foreground))]"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const queue = readWatchQueue();
        if (!queue.some((item) => item.href === href)) {
          writeWatchQueue([...queue, { href, title }]);
        }
        setAdded(true);
        window.setTimeout(() => setAdded(false), 1200);
      }}
      title="Add to queue"
    >
      {added ? "Added" : "Add to queue"}
    </Button>
  );
}
