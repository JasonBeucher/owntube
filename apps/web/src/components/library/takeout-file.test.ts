import { describe, expect, it } from "vitest";
import { readTakeoutFile } from "@/components/library/takeout-file";

const CHANNEL_A = "UCabcdefghijklmnopqrstuv";
const CHANNEL_B = "UCwxyzabcdefghijklmnopqr";

function htmlEntry(videoUrl: string, channelUrl?: string): string {
  const channel = channelUrl ? `<a href="${channelUrl}">A channel</a><br>` : "";
  return `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">Watched <a href="${videoUrl}">A video</a><br>${channel}11 Dec 2026, 21:40:00 CET<br></div>`;
}

describe("readTakeoutFile", () => {
  it("counts the videos of a JSON watch history", () => {
    const json = JSON.stringify([
      {
        titleUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        time: "2026-12-11T20:40:00Z",
      },
      { titleUrl: "https://youtu.be/aaaaaaaaaaa" },
      { titleUrl: "https://www.youtube.com/shorts/bbbbbbbbbbb" },
      { title: "Visited YouTube Music" },
      { titleUrl: "https://www.youtube.com/channel/UC123" },
      null,
    ]);
    expect(readTakeoutFile(json)).toEqual({
      ok: true,
      content: { kind: "history", videos: 3 },
    });
  });

  it("counts the videos of an HTML watch history, skipping entries without a channel", () => {
    const html = `<!DOCTYPE html><html><body>${[
      htmlEntry(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        `https://www.youtube.com/channel/${CHANNEL_A}`,
      ),
      htmlEntry("https://www.youtube.com/watch?v=aaaaaaaaaaa"),
      htmlEntry(
        "https://www.youtube.com/watch?v=bbbbbbbbbbb",
        `https://www.youtube.com/channel/${CHANNEL_B}`,
      ),
    ].join("")}</body></html>`;
    expect(readTakeoutFile(html)).toEqual({
      ok: true,
      content: { kind: "history", videos: 2 },
    });
  });

  it("counts the distinct channels of a subscriptions CSV", () => {
    const csv = [
      "﻿Channel Id,Channel Url,Channel Title",
      `${CHANNEL_A},http://www.youtube.com/channel/${CHANNEL_A},Bench Notes`,
      `${CHANNEL_B},http://www.youtube.com/channel/${CHANNEL_B},"Rail, Cities & More"`,
      `${CHANNEL_A},http://www.youtube.com/channel/${CHANNEL_A},Bench Notes`,
      "",
    ].join("\r\n");
    expect(readTakeoutFile(csv)).toEqual({
      ok: true,
      content: { kind: "subscriptions", channels: 2 },
    });
  });

  it("refuses an empty file", () => {
    expect(readTakeoutFile("  \n")).toEqual({
      ok: false,
      error: "This file is empty.",
    });
  });

  it("refuses broken JSON", () => {
    const result = readTakeoutFile('[{"titleUrl": ');
    expect(result.ok).toBe(false);
  });

  it("points an owntube backup to Settings", () => {
    const result = readTakeoutFile('{"version":1,"history":[]}');
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toContain("Settings");
  });

  it("refuses a history without any video", () => {
    expect(readTakeoutFile("[]")).toEqual({
      ok: false,
      error: "No watched videos were found in this file.",
    });
  });

  it("refuses a file that is none of the Takeout files", () => {
    const result = readTakeoutFile("name,score\nalice,3\n");
    expect(result.ok).toBe(false);
  });
});
