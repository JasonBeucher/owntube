"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { watchHref } from "@/components/home/home-rails";
import { HomeVideo } from "@/components/home/home-video";
import { IconCheck } from "@/components/ui/icons";
import { Menu, MenuItem, MenuLabel } from "@/components/ui/menu";
import { VideoCardSkeleton } from "@/components/ui/video-card";
import type { UnifiedVideo } from "@/server/services/proxy.types";
import styles from "./home.module.css";

const VIEWS = ["Grid", "Compact", "List"] as const;
export type FeedView = (typeof VIEWS)[number];

const VIEW_STORAGE_KEY = "owntube:homeLayout";

export function useFeedView() {
  const [view, selectView] = useState<FeedView>("Grid");
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
      const option = VIEWS.find((value) => value === stored);
      if (option) selectView(option);
    } catch {
      // Storage may be disabled in private browsing.
    }
  }, []);
  function setView(option: FeedView) {
    selectView(option);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, option);
    } catch {
      // Keep the selection for this page even when it can't be saved.
    }
  }
  return { view, setView };
}

export function GridControls({
  videos,
  view,
  setView,
}: {
  videos: readonly UnifiedVideo[];
  view: FeedView;
  setView: (view: FeedView) => void;
}) {
  const router = useRouter();
  const playable = videos.filter((video) => !video.isUpcoming);
  function openRandomVideo() {
    const video = playable[Math.floor(Math.random() * playable.length)];
    if (video) router.push(watchHref(video.videoId));
  }
  return (
    <div className={styles.tools}>
      {playable.length > 1 ? (
        <button
          type="button"
          className={styles.surprise}
          aria-label="Play a random video"
          title="Play a random video"
          onClick={openRandomVideo}
        >
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect
              x="4"
              y="4"
              width="16"
              height="16"
              rx="4"
              transform="rotate(-16 12 12)"
            />
            <path d="M7.4 9.5h.01M12 12h.01M16.6 14.5h.01" strokeWidth="3" />
          </svg>
          <span>Surprise me</span>
        </button>
      ) : null}
      <Menu
        label="Video layout"
        trigger={(props) => (
          <button
            {...props}
            type="button"
            className={styles.layout}
            aria-label="Change layout"
            title="Change layout"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
              <circle cx="9" cy="7" r="3" />
              <circle cx="15" cy="17" r="3" />
            </svg>
          </button>
        )}
      >
        <MenuLabel>Video layout</MenuLabel>
        {VIEWS.map((option) => (
          <MenuItem
            key={option}
            icon={
              option === view ? (
                <IconCheck className="text-accent" />
              ) : (
                <span className="size-5" />
              )
            }
            onSelect={() => setView(option)}
          >
            {option}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}

export function HomeGrid({
  videos,
  view,
  signedIn,
  recommended = false,
  eager = false,
}: {
  videos: readonly UnifiedVideo[];
  view: FeedView;
  signedIn: boolean;
  recommended?: boolean;
  eager?: boolean;
}) {
  return (
    <div className={styles.grid} data-layout={view}>
      {videos.map((video, index) => (
        <HomeVideo
          key={video.videoId}
          video={video}
          signedIn={signedIn}
          recommended={recommended}
          eager={eager && index < 3}
        />
      ))}
    </div>
  );
}

export function GridSkeleton() {
  return (
    <div className={styles.grid} aria-busy="true">
      {["a", "b", "c", "d", "e", "f"].map((key) => (
        <VideoCardSkeleton key={key} />
      ))}
    </div>
  );
}
