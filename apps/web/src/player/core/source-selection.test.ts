import { describe, expect, it } from "vitest";
import {
  adapterFor,
  closestProgressive,
  type PlaybackEnvironment,
  selectInitialCandidate,
  usableCandidates,
} from "@/player/core/source-selection";
import type { SourceCandidate } from "@/server/playback/plan.types";

const hls: SourceCandidate = { id: "hls", kind: "hls", src: "/m.m3u8" };
const split1080: SourceCandidate = {
  id: "split-0",
  kind: "split",
  label: "1080p",
  height: 1080,
  video: "/v1080",
  audio: [{ id: "audio-0", label: "English", src: "/a" }],
  defaultAudioId: "audio-0",
};
const muxed720: SourceCandidate = {
  id: "muxed-1",
  kind: "muxed",
  label: "720p",
  height: 720,
  src: "/m720",
};
const muxed360: SourceCandidate = {
  id: "muxed-2",
  kind: "muxed",
  label: "360p",
  height: 360,
  src: "/m360",
};
const all = [hls, split1080, muxed720, muxed360];

const desktop: PlaybackEnvironment = {
  supportsMse: true,
  nativeHls: false,
  isIos: false,
};
const iphone: PlaybackEnvironment = {
  supportsMse: false,
  nativeHls: true,
  isIos: true,
};

describe("adapterFor", () => {
  it("uses hls.js on desktop and the native player on iOS", () => {
    expect(adapterFor(hls, desktop)).toBe("hls");
    expect(adapterFor(hls, iphone)).toBe("native");
    expect(adapterFor(hls, { ...iphone, supportsMse: true })).toBe("native");
    expect(adapterFor(muxed720, desktop)).toBe("native");
    expect(adapterFor(split1080, desktop)).toBe("split");
  });
});

describe("usableCandidates", () => {
  it("drops HLS where neither hls.js nor the browser can play it", () => {
    expect(
      usableCandidates(all, { ...desktop, supportsMse: false }).map(
        (c) => c.id,
      ),
    ).toEqual(["split-0", "muxed-1", "muxed-2"]);
  });

  it("moves split pairs to the end on iOS", () => {
    expect(usableCandidates(all, iphone).map((c) => c.id)).toEqual([
      "hls",
      "muxed-1",
      "muxed-2",
      "split-0",
    ]);
  });
});

describe("closestProgressive", () => {
  it("takes the tallest at or below the height, else the shortest above", () => {
    expect(closestProgressive(all, 720)?.id).toBe("muxed-1");
    expect(closestProgressive(all, 480)?.id).toBe("muxed-2");
    expect(closestProgressive(all, 240)?.id).toBe("muxed-2");
    expect(closestProgressive(all, null)?.id).toBe("split-0");
    expect(closestProgressive([hls], 720)).toBeNull();
  });
});

describe("selectInitialCandidate", () => {
  const base = {
    candidates: all,
    preferredCandidateId: "split-0",
    preferredHeight: 1080,
    env: desktop,
  };

  it("starts on the plan's preferred candidate", () => {
    expect(selectInitialCandidate(base)?.id).toBe("split-0");
  });

  it("honors a ?source= override when such a source exists", () => {
    expect(selectInitialCandidate({ ...base, override: "hls" })?.id).toBe(
      "hls",
    );
    expect(selectInitialCandidate({ ...base, override: "muxed" })?.id).toBe(
      "muxed-1",
    );
    expect(
      selectInitialCandidate({
        ...base,
        candidates: [split1080],
        override: "hls",
      })?.id,
    ).toBe("split-0");
  });

  it("avoids a preferred split pair on iOS", () => {
    expect(selectInitialCandidate({ ...base, env: iphone })?.id).toBe("hls");
    expect(
      selectInitialCandidate({
        ...base,
        candidates: [split1080, muxed720],
        env: iphone,
      })?.id,
    ).toBe("muxed-1");
  });

  it("returns null when nothing is playable", () => {
    expect(
      selectInitialCandidate({
        ...base,
        candidates: [hls],
        preferredCandidateId: "hls",
        env: { ...desktop, supportsMse: false },
      }),
    ).toBeNull();
  });
});
