"use client";

import { useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

/**
 * False during SSR and hydration, true afterwards. Gate values read from
 * localStorage-backed stores with it so the first client render matches the
 * server HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
