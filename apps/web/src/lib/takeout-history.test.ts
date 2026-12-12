import { describe, expect, it } from "vitest";
import {
  parseTakeoutHistoryHtml,
  parseTakeoutHistoryJson,
  parseTakeoutHtmlDate,
} from "@/lib/takeout-history";

function outerCell(body: string, caption = ""): string {
  return `<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid"><div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">YouTube<br></p></div><div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">${body}</div><div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1 mdl-typography--text-right"></div><div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption">${caption}</div></div></div>`;
}

const UTC_2026_04_26_13_15_48 = Date.UTC(2026, 3, 26, 13, 15, 48) / 1000;

describe("parseTakeoutHtmlDate", () => {
  it("reads a French date in the export's zone", () => {
    expect(parseTakeoutHtmlDate("26 avr. 2026, 15:15:48 CEST")).toEqual({
      watchedAt: UTC_2026_04_26_13_15_48,
      legacyWatchedAt: UTC_2026_04_26_13_15_48 + 2 * 3600,
    });
  });

  it("reads an American date with its meridiem", () => {
    expect(parseTakeoutHtmlDate("Apr 26, 2026, 3:15:48 PM CEST")).toEqual({
      watchedAt: UTC_2026_04_26_13_15_48,
      legacyWatchedAt: UTC_2026_04_26_13_15_48 + 2 * 3600,
    });
  });

  it("reads numeric dates and UTC offsets", () => {
    expect(parseTakeoutHtmlDate("26.04.2026, 15:15:48 MESZ")?.watchedAt).toBe(
      UTC_2026_04_26_13_15_48,
    );
    expect(
      parseTakeoutHtmlDate("26 Apr 2026, 18:45:48 GMT+05:30")?.watchedAt,
    ).toBe(UTC_2026_04_26_13_15_48);
  });

  it("leaves out the legacy time when the zone is UTC", () => {
    expect(parseTakeoutHtmlDate("26 Apr 2026, 13:15:48 UTC")).toEqual({
      watchedAt: UTC_2026_04_26_13_15_48,
    });
  });

  it("refuses text without a date", () => {
    expect(parseTakeoutHtmlDate("Regardée à 18:44")).toBeNull();
    expect(parseTakeoutHtmlDate("no date here")).toBeNull();
  });
});

describe("parseTakeoutHistoryHtml", () => {
  it("reads the video, its title, the channel and the time", () => {
    const html = outerCell(
      'Vous avez regardé <a href="https://www.youtube.com/watch?v=ycj19tWO_I8">Rock &amp; Roll</a><br><a href="https://www.youtube.com/channel/UCYGjxo5ifuhnmvhPvCc3DJQ">Wankil Studio</a><br>26 avr. 2026, 15:15:48 CEST<br>',
    );
    expect(parseTakeoutHistoryHtml(html)).toEqual([
      {
        videoId: "ycj19tWO_I8",
        channelId: "UCYGjxo5ifuhnmvhPvCc3DJQ",
        videoTitle: "Rock & Roll",
        channelName: "Wankil Studio",
        watchedAt: UTC_2026_04_26_13_15_48,
        legacyWatchedAt: UTC_2026_04_26_13_15_48 + 2 * 3600,
      },
    ]);
  });

  it("keeps a watch without a channel, and drops a title that is only the link", () => {
    const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const html = outerCell(
      `Watched <a href="${url}">${url}</a><br>Apr 26, 2026, 1:15:48 PM UTC<br>`,
    );
    expect(parseTakeoutHistoryHtml(html)).toEqual([
      {
        videoId: "dQw4w9WgXcQ",
        channelId: null,
        videoTitle: null,
        channelName: null,
        watchedAt: UTC_2026_04_26_13_15_48,
      },
    ]);
  });

  it("skips ads, searches and removed videos", () => {
    const html = [
      outerCell(
        'Vous avez regardé <a href="https://www.youtube.com/watch?v=gpU1Ejpimd0">Ad</a><br>Regardée à 18:44<br>25 mai 2025, 18:44:17 CEST<br>',
        "<b>Informations détaillées :</b><br>&emsp;Des annonces Google<br>",
      ),
      outerCell(
        'Vous avez recherché <a href="https://www.youtube.com/results?search_query=lofi">lofi</a><br>25 mai 2025, 18:40:00 CEST<br>',
      ),
      outerCell(
        "Vous avez regardé une vidéo qui a été supprimée<br>25 mai 2025, 18:30:00 CEST<br>",
      ),
    ].join("");
    expect(parseTakeoutHistoryHtml(html)).toEqual([]);
  });

  it("reads content cells without their outer cell", () => {
    const html = `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">Watched <a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">Song</a><br><a href="https://www.youtube.com/channel/UC38IQsAvIsxxjztdMZQtwHA">Rick</a><br>2 Jan 2024, 10:00:00 UTC</div>`;
    expect(parseTakeoutHistoryHtml(html)).toHaveLength(1);
  });
});

describe("parseTakeoutHistoryJson", () => {
  it("reads activities, without the watched wording in the title", () => {
    expect(
      parseTakeoutHistoryJson([
        {
          header: "YouTube",
          title: "Vous avez regardé Never Gonna Give You Up",
          titleUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          subtitles: [
            {
              name: "Rick Astley",
              url: "https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw",
            },
          ],
          time: "2024-01-02T10:00:00.123Z",
        },
      ]),
    ).toEqual([
      {
        videoId: "dQw4w9WgXcQ",
        channelId: "UCuAXFkgsw1L7xaCfnd5JJOw",
        videoTitle: "Never Gonna Give You Up",
        channelName: "Rick Astley",
        watchedAt: Date.UTC(2024, 0, 2, 10) / 1000,
      },
    ]);
  });

  it("skips ads, removed videos and entries without a time", () => {
    expect(
      parseTakeoutHistoryJson([
        {
          title: "Watched An ad",
          titleUrl: "https://www.youtube.com/watch?v=gpU1Ejpimd0",
          time: "2024-01-02T10:00:00Z",
          details: [{ name: "From Google Ads" }],
        },
        {
          title: "Watched a video that has been removed",
          time: "2024-01-02T10:00:00Z",
        },
        {
          title: "Watched Song",
          titleUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        },
        null,
      ]),
    ).toEqual([]);
  });

  it("counts the same video at the same second once", () => {
    const entry = {
      title: "Watched Song",
      titleUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      time: "2024-01-02T10:00:00Z",
    };
    expect(parseTakeoutHistoryJson([entry, entry])).toHaveLength(1);
  });
});
