import { describe, expect, it } from "vitest";
import {
  SIDEBAR_LIMIT,
  sidebarVideos,
} from "@/app/watch/[videoId]/watch-sidebar";

function video(videoId: string, title = `Video ${videoId}`) {
  return { videoId, title };
}

describe("sidebarVideos", () => {
  it("leaves out the video playing and repeats", () => {
    const list = [video("now"), video("a"), video("b"), video("a")];
    expect(
      sidebarVideos("now", list, { hideRestricted: false }).map(
        (v) => v.videoId,
      ),
    ).toEqual(["a", "b"]);
  });

  it("hides members-only videos unless the viewer shows them", () => {
    const list = [video("a"), video("m", "Members only: behind the scenes")];
    expect(
      sidebarVideos("now", list, { hideRestricted: true }).map(
        (v) => v.videoId,
      ),
    ).toEqual(["a"]);
    expect(
      sidebarVideos("now", list, { hideRestricted: false }).map(
        (v) => v.videoId,
      ),
    ).toEqual(["a", "m"]);
  });

  it("stops at the column's limit", () => {
    const list = Array.from({ length: SIDEBAR_LIMIT + 5 }, (_, i) =>
      video(`v${i}`),
    );
    expect(sidebarVideos("now", list, { hideRestricted: false })).toHaveLength(
      SIDEBAR_LIMIT,
    );
  });
});
