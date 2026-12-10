let firstPathname: string | null = null;
let navigated = false;

/** Called by the shell on every route; remembers whether the app has moved since it opened. */
export function recordPathname(pathname: string): void {
  if (firstPathname === null) firstPathname = pathname;
  else if (pathname !== firstPathname) navigated = true;
}

/**
 * True once the viewer has moved between pages of the app in this tab, so a
 * history step back stays in the app instead of leaving for another site.
 */
export function hasInAppHistory(): boolean {
  return navigated;
}
