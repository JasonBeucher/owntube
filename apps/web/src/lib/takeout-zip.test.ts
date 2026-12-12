import { describe, expect, it } from "vitest";
import {
  listZipEntries,
  readZipEntryText,
  ZipFormatError,
} from "@/lib/takeout-zip";
import { buildZip } from "@/test/build-zip";

const FILES = [
  {
    path: "Takeout/YouTube et YouTube Music/abonnements/abonnements.csv",
    content: "ID des chaînes,URL des chaînes,Titres des chaînes\n",
    method: 0 as const,
  },
  {
    path: "Takeout/YouTube et YouTube Music/playlists/Vidéos de Musique.csv",
    content: "ID vidéo,Code temporel\n".repeat(50),
    method: 8 as const,
  },
];

describe("listZipEntries", () => {
  it("lists entries with their UTF-8 paths", async () => {
    const entries = await listZipEntries(buildZip(FILES));
    expect(entries.map((entry) => entry.path)).toEqual(
      FILES.map((file) => file.path),
    );
    expect(entries[1]?.method).toBe(8);
    expect(entries[1]?.uncompressedSize).toBe(
      new TextEncoder().encode(FILES[1]?.content).length,
    );
  });

  it("reads sizes and offsets from ZIP64 records", async () => {
    const entries = await listZipEntries(buildZip(FILES, { zip64: true }));
    expect(entries).toHaveLength(2);
    expect(entries[0]?.localHeaderOffset).toBe(0);
    expect(entries[1]?.localHeaderOffset).toBeGreaterThan(0);
    expect(entries[1]?.uncompressedSize).toBe(
      new TextEncoder().encode(FILES[1]?.content).length,
    );
  });

  it("rejects a file that isn't a zip archive", async () => {
    await expect(
      listZipEntries(new Blob(["just some text"])),
    ).rejects.toBeInstanceOf(ZipFormatError);
  });
});

describe("readZipEntryText", () => {
  it("reads stored and deflated entries", async () => {
    for (const zip64 of [false, true]) {
      const blob = buildZip(FILES, { zip64 });
      const entries = await listZipEntries(blob);
      const texts = await Promise.all(
        entries.map((entry) => readZipEntryText(blob, entry)),
      );
      expect(texts).toEqual(FILES.map((file) => file.content));
    }
  });

  it("refuses an archive cut short", async () => {
    const blob = buildZip(FILES);
    const [, entry] = await listZipEntries(blob);
    if (!entry) throw new Error("missing entry");
    await expect(
      readZipEntryText(blob, { ...entry, compressedSize: blob.size }),
    ).rejects.toBeInstanceOf(ZipFormatError);
  });
});
