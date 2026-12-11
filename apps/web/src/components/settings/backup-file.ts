export type BackupSummary = {
  /** Unix seconds, when the file says. */
  exportedAt: number | null;
  watched: number;
  reactions: number;
  subscriptions: number;
};

export type BackupRead =
  | { ok: true; summary: BackupSummary }
  | { ok: false; error: string };

const NOT_A_BACKUP = "This file isn't an owntube backup.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a backup picked for restore just enough to describe it before
 * sending it; the server validates every entry when it imports.
 */
export function readBackup(text: string): BackupRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (!isRecord(parsed)) return { ok: false, error: NOT_A_BACKUP };
  const {
    version,
    exportedAt,
    settings,
    watchHistory,
    interactions,
    subscriptions,
  } = parsed;
  if (
    !isRecord(settings) ||
    !Array.isArray(watchHistory) ||
    !Array.isArray(interactions) ||
    !Array.isArray(subscriptions)
  ) {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (version !== 1) {
    return {
      ok: false,
      error: "This backup comes from a version of owntube this one can't read.",
    };
  }
  return {
    ok: true,
    summary: {
      exportedAt:
        typeof exportedAt === "number" && Number.isFinite(exportedAt)
          ? exportedAt
          : null,
      watched: watchHistory.length,
      reactions: interactions.length,
      subscriptions: subscriptions.length,
    },
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** `owntube-backup-2026-12-11.json`, dated in the viewer's time zone. */
export function datedFileName(
  stem: string,
  extension: string,
  date: Date,
): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `owntube-${stem}-${day}.${extension}`;
}
