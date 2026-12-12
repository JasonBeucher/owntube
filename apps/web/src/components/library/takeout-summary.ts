import type { inferRouterOutputs } from "@trpc/server";
import type { TakeoutBundle } from "@/lib/takeout-archive";
import type { AppRouter } from "@/server/trpc/root";

/** The parts of an export the viewer can choose to import. */
export type TakeoutPart =
  | "history"
  | "subscriptions"
  | "playlists"
  | "watchLater";

export type TakeoutMode = "merge" | "replace";

const PARTS: readonly TakeoutPart[] = [
  "history",
  "subscriptions",
  "playlists",
  "watchLater",
];

type TakeoutImportCounts = inferRouterOutputs<AppRouter>["takeout"]["import"];

function count(value: number, one: string, many: string): string {
  return `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`;
}

/** The parts the export holds something for, in a fixed order. */
export function partsIn(bundle: TakeoutBundle): TakeoutPart[] {
  return PARTS.filter((part) => bundle[part].length > 0);
}

export function describePart(
  part: TakeoutPart,
  bundle: TakeoutBundle,
): { label: string; detail: string } {
  switch (part) {
    case "history":
      return {
        label: "Watch history",
        detail: count(bundle.history.length, "video", "videos"),
      };
    case "subscriptions":
      return {
        label: "Subscriptions",
        detail: count(bundle.subscriptions.length, "channel", "channels"),
      };
    case "playlists": {
      const videos = bundle.playlists.reduce(
        (total, playlist) => total + playlist.videos.length,
        0,
      );
      return {
        label: "Playlists",
        detail: `${count(bundle.playlists.length, "playlist", "playlists")} · ${count(videos, "video", "videos")}`,
      };
    }
    case "watchLater":
      return {
        label: "Watch later",
        detail: count(bundle.watchLater.length, "video", "videos"),
      };
  }
}

function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const CLEARED: Partial<Record<TakeoutPart, string>> = {
  history: "your history",
  subscriptions: "your subscriptions",
  watchLater: "your Watch later list",
};

/** What replacing deletes, for the chosen parts. */
export function describeReplace(parts: readonly TakeoutPart[]): string {
  const cleared = parts.flatMap((part) => CLEARED[part] ?? []);
  const emptiesPlaylists = parts.includes("playlists");
  if (cleared.length === 0) {
    return emptiesPlaylists
      ? "Empties your playlists that have the same name as one in the export first."
      : "";
  }
  return emptiesPlaylists
    ? `Deletes ${joinList(cleared)} first, and empties your playlists that have the same name as one in the export.`
    : `Deletes ${joinList(cleared)} first.`;
}

/** The toast after an import. */
export function describeImportResult(result: TakeoutImportCounts): string {
  const parts: string[] = [];
  if (result.history.added > 0) {
    parts.push(
      `${count(result.history.added, "video", "videos")} added to your history`,
    );
  }
  if (result.history.updated > 0) {
    parts.push(
      `${count(result.history.updated, "history entry", "history entries")} completed`,
    );
  }
  if (result.subscriptions.added > 0) {
    parts.push(
      count(
        result.subscriptions.added,
        "new subscription",
        "new subscriptions",
      ),
    );
  }
  if (result.playlists.created > 0) {
    parts.push(
      count(result.playlists.created, "new playlist", "new playlists"),
    );
  }
  if (result.playlists.videosAdded > 0) {
    parts.push(
      `${count(result.playlists.videosAdded, "video", "videos")} added to playlists`,
    );
  }
  if (result.watchLater.added > 0) {
    parts.push(
      `${count(result.watchLater.added, "video", "videos")} saved to Watch later`,
    );
  }
  return parts.length > 0
    ? `Imported: ${parts.join(", ")}.`
    : "Everything in this export was already here.";
}
