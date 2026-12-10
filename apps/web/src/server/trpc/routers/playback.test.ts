import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { users, watchHistory } from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

const VIDEO_ID = "dQw4w9WgXcQ";

function pipedStreams(over: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      videoId: VIDEO_ID,
      title: "Title",
      uploader: "Channel",
      uploaderUrl: "/channel/UC1",
      duration: 600,
      hls: "https://piped.test/hls/video.m3u8",
      videoStreams: [
        {
          url: "https://piped.test/videoplayback?itag=18",
          quality: "360p",
          videoOnly: false,
          mimeType: "video/mp4",
        },
      ],
      audioStreams: [],
      ...over,
    }),
  );
}

describe("playbackRouter", () => {
  beforeEach(() => {
    process.env.PIPED_BASE_URL = "https://piped.test";
    process.env.INVIDIOUS_BASE_URL = "disabled";
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(pipedStreams())),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.PIPED_BASE_URL;
    delete process.env.INVIDIOUS_BASE_URL;
  });

  it("gives a visitor a plan with HLS first and no resume point", async () => {
    const { db, sqlite } = createTestDb();
    const caller = appRouter.createCaller({ db, userId: null });
    const result = await caller.playback.plan({
      videoId: VIDEO_ID,
      purpose: "watch",
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.plan.preferredCandidateId).toBe("hls");
      expect(result.plan.candidates.map((c) => c.kind)).toEqual([
        "hls",
        "muxed",
      ]);
      expect(result.plan.resume).toBeNull();
    }
    sqlite.close();
  });

  it("resumes a signed-in viewer from their latest watch", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "plan@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();
    db.insert(watchHistory)
      .values([
        {
          userId: user.id,
          videoId: VIDEO_ID,
          channelId: "UC1",
          startedAt: now - 7200,
          positionSeconds: 90,
          videoDurationSeconds: 600,
          createdAt: now - 7200,
        },
        {
          userId: user.id,
          videoId: VIDEO_ID,
          channelId: "UC1",
          startedAt: now - 60,
          positionSeconds: 312,
          videoDurationSeconds: 600,
          createdAt: now - 60,
        },
      ])
      .run();
    const caller = appRouter.createCaller({ db, userId: user.id });
    const result = await caller.playback.plan({
      videoId: VIDEO_ID,
      purpose: "watch",
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.plan.resume).toEqual({
        positionSeconds: 312,
        videoDurationSeconds: 600,
        completed: false,
      });
    }
    sqlite.close();
  });

  it("reports an upcoming live stream instead of failing", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(
        pipedStreams({ hls: null, videoStreams: [], isUpcoming: true }),
      ),
    );
    const { db, sqlite } = createTestDb();
    const caller = appRouter.createCaller({ db, userId: null });
    const result = await caller.playback.plan({
      videoId: VIDEO_ID,
      purpose: "watch",
    });
    expect(result.status).toBe("upcoming");
    sqlite.close();
  });
});
