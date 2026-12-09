import { useEffect, useRef, useState } from "react";
import { useTVEventHandler } from "react-native";
import { createLongPressGuard, createRemoteKeyReader } from "@/lib/remote-keys";

/**
 * One callback per remote key press (see lib/remote-keys.ts for what Android
 * TV actually sends): short presses arrive on their key-up, held keys as one
 * "longRight"/"longSelect"… on their key-down, and held Left/Right repeat
 * every 200ms until released. `onRelease` gets the key-up of a held key.
 */
export function useRemoteKeys(
  onKey: (key: string) => void,
  onRelease?: (key: string) => void,
): void {
  const handlersRef = useRef({ onKey, onRelease });
  handlersRef.current = { onKey, onRelease };
  const [reader] = useState(() =>
    createRemoteKeyReader({
      onKey: (key) => handlersRef.current.onKey(key),
      onRelease: (key) => handlersRef.current.onRelease?.(key),
    }),
  );
  useEffect(() => reader.stop, [reader]);
  useTVEventHandler(reader.read);
}

const longPress = createLongPressGuard();

export const setLongPressTarget = longPress.setTarget;
export const clearLongPressTarget = longPress.clearTarget;
export const triggerLongPress = longPress.trigger;
export const releaseLongPress = longPress.release;

/**
 * Wraps an onPress so the click ending a long press is ignored, on the card
 * and on the menu that the long press opened.
 */
export function pressUnlessLongPressed(onPress: () => void): () => void {
  return () => {
    if (longPress.swallowsPress()) return;
    onPress();
  };
}

/** Long enough for the initial focus request to land natively. */
const INITIAL_FOCUS_MS = 500;

/**
 * `hasTVPreferredFocus` that switches itself off shortly after mount. Left
 * on, Android TV re-applies it on later layout passes and yanks focus back —
 * the rail expanding made the search keyboard steal focus from it, so Left
 * from the first key could never reach the menu. The re-render is forced
 * because nothing else would send the prop change to native.
 */
export function useInitialFocus(): boolean {
  const [initial, setInitial] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setInitial(false), INITIAL_FOCUS_MS);
    return () => clearTimeout(timer);
  }, []);
  return initial;
}
