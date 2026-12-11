import { describe, expect, it } from "vitest";
import { datedFileName, readBackup } from "@/components/settings/backup-file";

const backup = {
  version: 1,
  exportedAt: 1_765_400_000,
  settings: { theme: "dark" },
  watchHistory: [{ videoId: "a" }, { videoId: "b" }],
  interactions: [{ videoId: "a", type: "like" }],
  subscriptions: [],
};

describe("readBackup", () => {
  it("counts what a backup holds", () => {
    expect(readBackup(JSON.stringify(backup))).toEqual({
      ok: true,
      summary: {
        exportedAt: 1_765_400_000,
        watched: 2,
        reactions: 1,
        subscriptions: 0,
      },
    });
  });

  it("tolerates a missing export date", () => {
    const result = readBackup(
      JSON.stringify({ ...backup, exportedAt: undefined }),
    );
    expect(result.ok && result.summary.exportedAt).toBeNull();
  });

  it("rejects text that isn't JSON or isn't a backup", () => {
    expect(readBackup("not json")).toEqual({
      ok: false,
      error: "This file isn't an owntube backup.",
    });
    expect(readBackup("[]").ok).toBe(false);
    expect(
      readBackup(JSON.stringify({ ...backup, watchHistory: "x" })).ok,
    ).toBe(false);
  });

  it("explains a backup from another format version", () => {
    const result = readBackup(JSON.stringify({ ...backup, version: 2 }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/version/);
  });
});

describe("datedFileName", () => {
  it("dates the file in local time with padded parts", () => {
    expect(datedFileName("backup", "json", new Date(2026, 0, 5, 23, 30))).toBe(
      "owntube-backup-2026-01-05.json",
    );
  });
});
