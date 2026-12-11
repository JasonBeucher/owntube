import type { ReactNode } from "react";

/** The search page's heading, long queries wrapping. */
export function SearchTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="font-display text-[1.625rem] leading-tight font-extrabold tracking-[-0.02em] break-words sm:text-[2rem]">
      {children}
    </h1>
  );
}
