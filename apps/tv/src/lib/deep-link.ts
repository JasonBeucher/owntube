/**
 * Links that open the app on one video, from outside it (the box's home screen shows the recommended videos and
 * opens the one picked): tube.own.tv://watch/<videoId>?title=…&channel=…
 * The title and channel only fill the player's header until the video's details arrive.
 */
export type LinkedVideo = { videoId: string; title: string; channelName?: string };

export function linkedVideo(url: string | null | undefined): LinkedVideo | null {
  const match = url?.match(/^tube\.own\.tv:\/\/watch\/([A-Za-z0-9_-]{6,20})\/?(?:\?(.*))?$/);
  if (!match) return null;
  // React Native's URLSearchParams has no get(): read the query by hand.
  const query = new Map<string, string>();
  for (const pair of (match[2] ?? "").split("&")) {
    const [key, value = ""] = pair.split("=");
    if (!key) continue;
    try {
      query.set(decodeURIComponent(key), decodeURIComponent(value.replace(/\+/g, " ")));
    } catch {
      // a malformed escape: ignore that field, the video still opens
    }
  }
  return {
    videoId: match[1],
    title: query.get("title") ?? "",
    channelName: query.get("channel") || undefined,
  };
}
