export type ShareOutcome = "shared" | "copied" | "dismissed" | "failed";

export type ShareTarget = { url: string; title?: string };

export type ShareMethods = {
  /** The system share sheet (`navigator.share`), when the browser has one. */
  share?: (target: ShareTarget) => Promise<void>;
  /** Puts the link on the clipboard. */
  copy?: (text: string) => Promise<void>;
};

function isAbort(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

/**
 * Offers the link to the system share sheet, or copies it when there is no
 * sheet or the browser refuses to open one. Closing the sheet is not a
 * failure: nothing more happens.
 */
export async function shareLink(
  target: ShareTarget,
  { share, copy }: ShareMethods,
): Promise<ShareOutcome> {
  if (share) {
    try {
      await share(target);
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "dismissed";
    }
  }
  if (!copy) return "failed";
  try {
    await copy(target.url);
    return "copied";
  } catch {
    return "failed";
  }
}
