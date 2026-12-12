import { describe, expect, it } from "vitest";
import {
  buildTakeoutBundle,
  isEmptyTakeoutBundle,
  readTakeoutFiles,
  TakeoutReadError,
} from "@/lib/takeout-archive";
import { buildZip } from "@/test/build-zip";

const ROOT = "Takeout/YouTube et YouTube Music";

const WATCH_HISTORY_JSON = JSON.stringify([
  {
    title: "Watched Song",
    titleUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    subtitles: [
      {
        name: "Rick Astley",
        url: "https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw",
      },
    ],
    time: "2024-01-02T10:00:00Z",
  },
]);

const SUBSCRIPTIONS_CSV =
  "Channel Id,Channel Url,Channel Title\nUC-1c7ebjoZoh1yTM6qL3R7g,http://www.youtube.com/channel/UC-1c7ebjoZoh1yTM6qL3R7g,slash anim";

function playlistCsv(...videoIds: string[]): string {
  return [
    "Video ID,Playlist Video Creation Timestamp",
    ...videoIds.map((id) => `${id},2023-01-01T12:00:00+00:00`),
  ].join("\n");
}

describe("buildTakeoutBundle", () => {
  it("sorts files by what they hold", () => {
    const bundle = buildTakeoutBundle([
      { path: `${ROOT}/history/watch-history.json`, text: WATCH_HISTORY_JSON },
      {
        path: `${ROOT}/subscriptions/subscriptions.csv`,
        text: SUBSCRIPTIONS_CSV,
      },
      {
        path: `${ROOT}/playlists/Road trip-videos.csv`,
        text: playlistCsv("aaaaaaaaaaa", "bbbbbbbbbbb"),
      },
      {
        path: `${ROOT}/playlists/Vidéos de Watch later.csv`,
        text: playlistCsv("ccccccccccc"),
      },
      {
        path: `${ROOT}/channels/channel.csv`,
        text: "Channel ID\nUCRp9MYu31-XujN38VRdERmQ",
      },
      { path: `${ROOT}/history/search-history.json`, text: "[]" },
    ]);
    expect(bundle.history.map((watch) => watch.videoId)).toEqual([
      "dQw4w9WgXcQ",
    ]);
    expect(bundle.subscriptions).toEqual(["UC-1c7ebjoZoh1yTM6qL3R7g"]);
    expect(bundle.playlists).toEqual([
      {
        name: "Road trip",
        videos: [
          { videoId: "aaaaaaaaaaa", addedAt: 1672574400 },
          { videoId: "bbbbbbbbbbb", addedAt: 1672574400 },
        ],
      },
    ]);
    expect(bundle.watchLater).toEqual([
      { videoId: "ccccccccccc", addedAt: 1672574400 },
    ]);
  });

  it("merges playlists of the same name and watches listed twice", () => {
    const bundle = buildTakeoutBundle([
      { path: "watch-history.json", text: WATCH_HISTORY_JSON },
      { path: "copy/watch-history.json", text: WATCH_HISTORY_JSON },
      { path: "a/Mix-videos.csv", text: playlistCsv("aaaaaaaaaaa") },
      {
        path: "b/Mix-videos.csv",
        text: playlistCsv("aaaaaaaaaaa", "bbbbbbbbbbb"),
      },
    ]);
    expect(bundle.history).toHaveLength(1);
    expect(bundle.playlists).toHaveLength(1);
    expect(bundle.playlists[0]?.videos).toHaveLength(2);
  });

  it("finds nothing in files that hold nothing to import", () => {
    const bundle = buildTakeoutBundle([
      { path: "notes.csv", text: "a,b\nc,d" },
      { path: "backup.json", text: '{"version":1}' },
      { path: "broken.json", text: "[{" },
    ]);
    expect(isEmptyTakeoutBundle(bundle)).toBe(true);
  });
});

describe("readTakeoutFiles", () => {
  it("reads the import data out of every part of an archive", async () => {
    const first = buildZip([
      {
        path: `${ROOT}/historique/watch-history.json`,
        content: WATCH_HISTORY_JSON,
      },
      { path: `${ROOT}/vidéos/clip.mp4`, content: "not read", method: 0 },
      {
        path: "Takeout/Mon activité/YouTube/MonActivité.json",
        content: JSON.stringify([
          {
            title: "Watched Other",
            titleUrl: "https://www.youtube.com/watch?v=zzzzzzzzzzz",
            time: "2024-01-03T10:00:00Z",
          },
        ]),
      },
    ]);
    const second = buildZip(
      [
        {
          path: `${ROOT}/abonnements/abonnements.csv`,
          content: SUBSCRIPTIONS_CSV,
        },
      ],
      { zip64: true },
    );
    const bundle = await readTakeoutFiles([
      new File([first], "takeout-001.zip", { type: "application/zip" }),
      new File([second], "takeout-002.zip"),
    ]);
    expect(bundle.history.map((watch) => watch.videoId)).toEqual([
      "dQw4w9WgXcQ",
    ]);
    expect(bundle.subscriptions).toEqual(["UC-1c7ebjoZoh1yTM6qL3R7g"]);
  });

  it("reads files taken out of the archive", async () => {
    const bundle = await readTakeoutFiles([
      new File([SUBSCRIPTIONS_CSV], "subscriptions.csv"),
    ]);
    expect(bundle.subscriptions).toHaveLength(1);
  });

  it("explains what it can't open", async () => {
    await expect(
      readTakeoutFiles([new File(["x"], "takeout.tgz")]),
    ).rejects.toThrow(/Export again as \.zip/);
    await expect(
      readTakeoutFiles([new File(["not a zip"], "takeout.zip")]),
    ).rejects.toBeInstanceOf(TakeoutReadError);
  });
});
