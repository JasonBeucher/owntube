import { describe, expect, it } from "vitest";
import {
  canPreview,
  hoverStartsPreview,
  previewPlan,
} from "@/player/core/hover-preview";
import type { PlaybackPlan } from "@/server/playback/plan.types";

const plan = (candidates: PlaybackPlan["candidates"]): PlaybackPlan => ({
  videoId: "dQw4w9WgXcQ",
  purpose: "preview",
  title: "A video",
  channelId: null,
  channelName: null,
  poster: null,
  durationSeconds: 212,
  isLive: false,
  upstream: "piped",
  candidates,
  preferredCandidateId: candidates[0]?.id ?? "",
  preferredHeight: null,
  resume: null,
  sponsorBlock: null,
  chapters: [],
  storyboard: null,
  captions: [],
});

describe("canPreview", () => {
  it("previews a regular video", () => {
    expect(canPreview({ videoId: "dQw4w9WgXcQ" })).toBe(true);
  });

  it("skips upcoming videos and malformed ids", () => {
    expect(canPreview({ videoId: "dQw4w9WgXcQ", isUpcoming: true })).toBe(
      false,
    );
    expect(canPreview({ videoId: "short" })).toBe(false);
  });
});

describe("hoverStartsPreview", () => {
  it("starts for a mouse", () => {
    expect(hoverStartsPreview("mouse", false)).toBe(true);
  });

  it("never starts for touch or pen, or when saving data", () => {
    expect(hoverStartsPreview("touch", false)).toBe(false);
    expect(hoverStartsPreview("pen", false)).toBe(false);
    expect(hoverStartsPreview("mouse", true)).toBe(false);
  });
});

describe("previewPlan", () => {
  it("returns the plan when it has a source", () => {
    const playable = plan([
      {
        id: "preview",
        kind: "muxed",
        label: "Preview",
        height: null,
        src: "/v",
      },
    ]);
    expect(previewPlan({ status: "ok", plan: playable })).toBe(playable);
  });

  it("returns null without a source or for any other outcome", () => {
    expect(previewPlan({ status: "ok", plan: plan([]) })).toBeNull();
    expect(
      previewPlan({ status: "upcoming", videoId: "dQw4w9WgXcQ", message: "" }),
    ).toBeNull();
  });
});
