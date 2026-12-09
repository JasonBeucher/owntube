/**
 * Remote keys as react-native-tvos delivers them on Android with key-down
 * events off (`ReactFeatureFlags.enableKeyDownEvents`): a short press arrives
 * only as its key-up ("right"). A key held past ~300ms arrives as one long
 * key-down ("longRight") and, on release, the same long name as a key-up,
 * with nothing in between.
 */
export type RemoteKeyEvent = { eventType: string; eventKeyAction?: number };

const KEY_UP = 1;
/** Held Left/Right repeat at this pace; the seek bar speeds up on repeats. */
export const HELD_KEY_REPEAT_MS = 200;
/** A key-up lost to another window must not leave a repeat running. */
const MAX_REPEAT_MS = 30_000;
const REPEATED_KEYS = new Set(["longLeft", "longRight"]);

export type RemoteKeyReader = {
  read: (event: RemoteKeyEvent) => void;
  stop: () => void;
};

/**
 * One `onKey` per press: the key-up of a held key is reported through
 * `onRelease` instead, and held Left/Right repeat `onKey` until that key-up.
 */
export function createRemoteKeyReader(handlers: {
  onKey: (key: string) => void;
  onRelease?: (key: string) => void;
}): RemoteKeyReader {
  const held = new Set<string>();
  let repeat: ReturnType<typeof setInterval> | null = null;

  const stop = () => {
    if (repeat) clearInterval(repeat);
    repeat = null;
  };

  const read = (event: RemoteKeyEvent) => {
    const key = event.eventType;
    if (key === "focus" || key === "blur" || key === "pan") return;
    if (event.eventKeyAction === KEY_UP) {
      if (held.delete(key)) {
        if (REPEATED_KEYS.has(key)) stop();
        handlers.onRelease?.(key);
        return;
      }
      handlers.onKey(key);
      return;
    }
    held.add(key);
    stop();
    handlers.onKey(key);
    if (!REPEATED_KEYS.has(key)) return;
    const startedAt = Date.now();
    repeat = setInterval(() => {
      if (Date.now() - startedAt > MAX_REPEAT_MS) {
        held.delete(key);
        stop();
        return;
      }
      handlers.onKey(key);
    }, HELD_KEY_REPEAT_MS);
  };

  return { read, stop };
}

/** The click ending a long press reaches JS a frame after its key-up. */
const RELEASE_CLICK_MS = 400;
/** A key-up lost to another window must not swallow presses for good. */
const MAX_HOLD_MS = 10_000;

/**
 * Long-press OK. Pressable's `onLongPress` never fires from a remote on
 * Android TV: the native side only emits a "longSelect" key event, then still
 * clicks whatever is focused on release — by then often the first row of the
 * menu the long press opened. So the focused card registers itself as the
 * long-press target, the Shell routes "longSelect" to it, and presses are
 * swallowed until the click that follows the key-up.
 */
export function createLongPressGuard() {
  let target: (() => void) | null = null;
  let heldSince = 0;
  let swallowUntil = 0;
  return {
    setTarget(handler: (() => void) | null): void {
      target = handler;
    },
    clearTarget(handler: (() => void) | undefined): void {
      if (target === handler) target = null;
    },
    trigger(): void {
      if (!target) return;
      heldSince = Date.now();
      target();
    },
    release(): void {
      if (!heldSince) return;
      heldSince = 0;
      swallowUntil = Date.now() + RELEASE_CLICK_MS;
    },
    /** True for presses that belong to the long press, never a real one. */
    swallowsPress(): boolean {
      const now = Date.now();
      if (heldSince && now - heldSince < MAX_HOLD_MS) return true;
      heldSince = 0;
      if (now < swallowUntil) {
        swallowUntil = 0;
        return true;
      }
      return false;
    },
  };
}
