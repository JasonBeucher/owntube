import { describe, expect, it } from "vitest";
import {
  isWatchLaterPlaylist,
  parseTakeoutPlaylistCsv,
  parseTakeoutSubscriptionsCsv,
} from "@/lib/takeout-lists";

describe("parseTakeoutPlaylistCsv", () => {
  it("reads a playlist file named after the playlist", () => {
    const csv = [
      "ID vidéo,Code temporel de création de la vidéo de la playlist",
      "D-Q4aDuX3wY,2019-06-17T00:46:49+00:00",
      " -viFB-0nnyY,2019-07-12T03:42:15+00:00",
      "D-Q4aDuX3wY,2019-08-01T00:00:00+00:00",
      "",
      "",
    ].join("\n");
    expect(
      parseTakeoutPlaylistCsv(
        "Takeout/YouTube et YouTube Music/playlists/Vidéos de Blbl.csv",
        csv,
      ),
    ).toEqual({
      name: "Blbl",
      videos: [
        {
          videoId: "D-Q4aDuX3wY",
          addedAt: Date.UTC(2019, 5, 17, 0, 46, 49) / 1000,
        },
        {
          videoId: "-viFB-0nnyY",
          addedAt: Date.UTC(2019, 6, 12, 3, 42, 15) / 1000,
        },
      ],
    });
  });

  it("strips the English file suffix", () => {
    const playlist = parseTakeoutPlaylistCsv(
      "playlists/Road trip-videos.csv",
      "Video ID,Playlist Video Creation Timestamp\ndQw4w9WgXcQ,2023-01-01T12:00:00+00:00",
    );
    expect(playlist?.name).toBe("Road trip");
  });

  it("takes the title from the header block of older exports", () => {
    const csv = [
      "Playlist Id,Channel Id,Time Created,Time Updated,Title,Description,Visibility",
      'PLJlr6NWIOkiGChBoILquV-3yqTUtfYOiG,UCRp9MYu31-XujN38VRdERmQ,2019-01-01 12:00:00 UTC,2019-01-02 12:00:00 UTC,"Chill, mostly",,Private',
      "",
      "Video Id,Time Added",
      "dQw4w9WgXcQ,2019-01-01 12:00:00 UTC",
    ].join("\n");
    expect(parseTakeoutPlaylistCsv("playlists/x.csv", csv)).toEqual({
      name: "Chill, mostly",
      videos: [
        { videoId: "dQw4w9WgXcQ", addedAt: Date.UTC(2019, 0, 1, 12) / 1000 },
      ],
    });
  });

  it("ignores other files that start with a video id", () => {
    const songs =
      "ID vidéo,Song Title,Album Title\nTlZuZcbtKvA,.WAV,AU REVOIR SIMEON";
    const texts =
      "ID vidéo,Code temporel de création du texte de la vidéo,Description,Titre,Mise à jour\nXdxHJ4gypAU,2024-08-10T15:40:44.205261+00:00,,Launcher,2024-08-10T15:40:44.205261+00:00";
    const playlistIndex =
      "ID de la playlist,Ajouter les nouvelles vidéos en haut\nPLJlr6NWIOkiGChBoILquV-3yqTUtfYOiG,Faux";
    expect(
      parseTakeoutPlaylistCsv("music library songs.csv", songs),
    ).toBeNull();
    expect(parseTakeoutPlaylistCsv("textes de la vidéo.csv", texts)).toBeNull();
    expect(parseTakeoutPlaylistCsv("playlists.csv", playlistIndex)).toBeNull();
  });
});

describe("isWatchLaterPlaylist", () => {
  it("recognizes YouTube's Watch later list, not lookalikes", () => {
    expect(isWatchLaterPlaylist("Watch later")).toBe(true);
    expect(isWatchLaterPlaylist("À regarder plus tard")).toBe(true);
    expect(isWatchLaterPlaylist("À regarder plus tard 2")).toBe(false);
    expect(isWatchLaterPlaylist("a regarder")).toBe(false);
  });
});

describe("parseTakeoutSubscriptionsCsv", () => {
  it("reads the channels of subscriptions.csv", () => {
    const csv = [
      "ID des chaînes,URL des chaînes,Titres des chaînes",
      "UC-1c7ebjoZoh1yTM6qL3R7g,http://www.youtube.com/channel/UC-1c7ebjoZoh1yTM6qL3R7g,slash anim",
      "UC-86WpU2f7J_es2gWJSuX-w,http://www.youtube.com/channel/UC-86WpU2f7J_es2gWJSuX-w,CryZENx",
      "UC-86WpU2f7J_es2gWJSuX-w,http://www.youtube.com/channel/UC-86WpU2f7J_es2gWJSuX-w,CryZENx",
    ].join("\n");
    expect(parseTakeoutSubscriptionsCsv(csv)).toEqual([
      "UC-1c7ebjoZoh1yTM6qL3R7g",
      "UC-86WpU2f7J_es2gWJSuX-w",
    ]);
  });

  it("ignores files listing the account's own channel id", () => {
    const channel =
      "ID de la chaîne,Pays de la chaîne\nUCRp9MYu31-XujN38VRdERmQ,FR";
    const comments =
      "ID du commentaire,ID de la chaîne,Code temporel\nUgwC47z4Q40Xu3Yaz6R4AaABAg,UCRp9MYu31-XujN38VRdERmQ,2026-03-16T09:53:22+00:00";
    expect(parseTakeoutSubscriptionsCsv(channel)).toEqual([]);
    expect(parseTakeoutSubscriptionsCsv(comments)).toEqual([]);
  });
});
