export type SourceKind = "piped" | "invidious";

export const SOURCE_NAMES: Record<SourceKind, string> = {
  piped: "Piped",
  invidious: "Invidious",
};

/** One editable address in the instance sheet; `id` keeps rows stable while typing. */
export type InstanceDraftRow = { id: number; url: string };

export type InstanceDraft = {
  rows: InstanceDraftRow[];
  /** Row id of the instance tried first. */
  preferredId: number | null;
};

export type InstancePatch =
  | { pipedBaseUrls: string[]; preferredPipedBaseUrl?: string }
  | { invidiousBaseUrls: string[]; preferredInvidiousBaseUrl?: string };

export type DraftResult =
  | { ok: true; urls: string[]; preferredUrl: string | undefined }
  | { ok: false; errors: Record<number, string> };

/** Same form the server stores: trimmed, without trailing slashes. */
export function normalizeInstanceUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

/** Null when the address can be saved. */
export function instanceUrlError(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "Enter the full address, including https://.";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return "Use an address that starts with https:// or http://.";
  }
  return null;
}

/** Starts the sheet from the account's saved list; an empty row when it has none. */
export function draftFromSaved(
  urls: readonly string[],
  preferredUrl: string | undefined,
): InstanceDraft {
  const rows = (urls.length > 0 ? urls : [""]).map((url, index) => ({
    id: index,
    url,
  }));
  const preferred = rows.find((row) => row.url && row.url === preferredUrl)?.id;
  return { rows, preferredId: preferred ?? (urls.length > 0 ? 0 : null) };
}

/**
 * Checks every row and resolves the list to save. Blank rows are dropped;
 * an invalid or repeated address blocks the save with a message on its row.
 * The preferred instance falls back to the first one when its row is gone.
 */
export function resolveDraft(draft: InstanceDraft): DraftResult {
  const errors: Record<number, string> = {};
  const urls: string[] = [];
  let preferredUrl: string | undefined;
  for (const row of draft.rows) {
    const normalized = normalizeInstanceUrl(row.url);
    if (!normalized) continue;
    const error = instanceUrlError(normalized);
    if (error) {
      errors[row.id] = error;
      continue;
    }
    if (urls.includes(normalized)) {
      errors[row.id] = "This address is already in the list.";
      continue;
    }
    urls.push(normalized);
    if (row.id === draft.preferredId) preferredUrl = normalized;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, urls, preferredUrl: preferredUrl ?? urls[0] };
}

/** The `settings.update` patch for one source; an empty list means "use the server default". */
export function instancePatch(
  kind: SourceKind,
  urls: string[],
  preferredUrl: string | undefined,
): InstancePatch {
  return kind === "piped"
    ? { pipedBaseUrls: urls, preferredPipedBaseUrl: preferredUrl }
    : { invidiousBaseUrls: urls, preferredInvidiousBaseUrl: preferredUrl };
}
