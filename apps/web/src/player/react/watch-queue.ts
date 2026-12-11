"use client";

import { useEffect } from "react";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import {
  enqueue,
  parseStoredQueue,
  playNext,
  type QueueItem,
  withoutVideo,
} from "@/player/core/watch-queue";

/** Same key as the previous player, so queues saved before the rebuild survive. */
const STORAGE_KEY = "ot:watch-queue";

const queueStore = createStore<{ items: QueueItem[] }>(() => ({ items: [] }));
let hydrated = false;

function readStored(): QueueItem[] {
  try {
    return parseStoredQueue(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]"),
    );
  } catch {
    return [];
  }
}

/** Loads the saved queue once, and follows changes made in other tabs. */
function hydrate() {
  if (hydrated) return;
  hydrated = true;
  queueStore.setState({ items: readStored() });
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) queueStore.setState({ items: readStored() });
  });
}

function save(items: QueueItem[]) {
  queueStore.setState({ items });
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* storage full or blocked: the queue still works for this page */
  }
}

/** The viewer's "play next" queue, kept in this browser. */
export const watchQueue = {
  add(item: QueueItem) {
    hydrate();
    save(enqueue(queueStore.getState().items, item));
  },
  playNext(item: QueueItem) {
    hydrate();
    save(playNext(queueStore.getState().items, item));
  },
  remove(videoId: string) {
    hydrate();
    const items = queueStore.getState().items;
    if (items.some((item) => item.videoId === videoId)) {
      save(withoutVideo(items, videoId));
    }
  },
};

export function useWatchQueue(): QueueItem[] {
  useEffect(hydrate, []);
  return useStore(queueStore, (state) => state.items);
}
