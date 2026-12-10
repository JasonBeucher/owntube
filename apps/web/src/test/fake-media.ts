/**
 * Just enough of an HTMLMediaElement to drive the player engine in Node:
 * properties the engine reads and writes, plus `emit` so a test plays the
 * browser's part and fires media events when it wants them.
 */
export class FakeMedia extends EventTarget {
  src = "";
  currentTime = 0;
  duration = Number.NaN;
  paused = true;
  muted = false;
  volume = 1;
  playbackRate = 1;
  readyState = 0;
  seeking = false;
  videoWidth = 0;
  videoHeight = 0;
  playsInline = false;
  preload = "";
  preservesPitch = false;
  error: { code: number; message: string } | null = null;
  parentNode: unknown = null;
  isConnected = false;
  ownerDocument = null;
  seekable = ranges([]);
  buffered = ranges([]);
  attributes = new Map<string, string>();
  /** What the next `play()` does; tests set "reject" to simulate a refused autoplay. */
  playResult: "resolve" | "reject" = "resolve";

  get currentSrc() {
    return this.src;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  removeAttribute(name: string) {
    if (name === "src") this.src = "";
    this.attributes.delete(name);
  }

  load() {
    this.readyState = 0;
    this.paused = true;
    this.error = null;
  }

  play(): Promise<void> {
    if (this.playResult === "reject") {
      const error = new Error("autoplay refused");
      error.name = "NotAllowedError";
      return Promise.reject(error);
    }
    this.paused = false;
    this.emit("play");
    return Promise.resolve();
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.emit("pause");
  }

  remove() {
    this.parentNode = null;
  }

  emit(type: string) {
    this.dispatchEvent(new Event(type));
  }

  /** The browser loaded metadata and can play. */
  ready(duration: number) {
    this.readyState = 4;
    this.duration = duration;
    this.videoWidth = 1920;
    this.videoHeight = 1080;
    this.emit("loadedmetadata");
    this.emit("canplay");
  }

  /** The media failed with a `MediaError` code. */
  fail(code: number) {
    this.error = { code, message: `code ${code}` };
    this.emit("error");
  }
}

function ranges(list: [number, number][]) {
  return {
    length: list.length,
    start: (index: number) => list[index]?.[0] ?? 0,
    end: (index: number) => list[index]?.[1] ?? 0,
  };
}

/** A container that records what was moved into it. */
export function fakeContainer(name: string) {
  return {
    name,
    appendChild(child: { parentNode: unknown }) {
      child.parentNode = this;
      return child;
    },
  };
}

/** Manually driven timers: `runIntervals()` fires every interval once. */
export function fakeTimers() {
  const intervals = new Map<number, () => void>();
  const timeouts = new Map<number, () => void>();
  let next = 1;
  return {
    timers: {
      setTimeout: (callback: () => void) => {
        const id = next++;
        timeouts.set(id, callback);
        return id;
      },
      clearTimeout: (id: unknown) => {
        timeouts.delete(id as number);
      },
      setInterval: (callback: () => void) => {
        const id = next++;
        intervals.set(id, callback);
        return id;
      },
      clearInterval: (id: unknown) => {
        intervals.delete(id as number);
      },
    },
    runIntervals() {
      for (const callback of [...intervals.values()]) callback();
    },
    runTimeouts() {
      const pending = [...timeouts.values()];
      timeouts.clear();
      for (const callback of pending) callback();
    },
  };
}
