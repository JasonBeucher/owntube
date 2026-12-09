import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";
import type { UnifiedVideo } from "@/lib/api";

export type Tab =
  | "search"
  | "home"
  | "shorts"
  | "subscriptions"
  | "library"
  | "settings";

/** Library lists that open as a full page (all support Play all / Shuffle). */
export type ListSource =
  | { kind: "history" }
  | { kind: "saved" }
  | { kind: "liked" }
  | { kind: "shared" }
  | { kind: "playlist"; playlistId: number };

/**
 * Full-screen pages pushed over the tab shell. Back always pops exactly one,
 * so there is never a page without a way out.
 */
export type Route =
  | {
      name: "watch";
      /** Play queue; related videos take over once it runs out. */
      queue: UnifiedVideo[];
      index: number;
      queueTitle?: string;
    }
  | { name: "channel"; channelId: string; channelName?: string }
  | { name: "list"; source: ListSource; title: string }
  | { name: "channels" }
  | { name: "shorts"; videos: UnifiedVideo[]; index: number };

export type Navigation = {
  tab: Tab;
  setTab: (tab: Tab) => void;
  push: (route: Route) => void;
  pop: () => void;
};

export const NavigationContext = createContext<Navigation | null>(null);

export function useNavigation(): Navigation {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error("useNavigation outside of the Shell");
  return navigation;
}

/** Plays one video (or a queue starting at `index`). */
export function playVideo(
  navigation: Navigation,
  videos: UnifiedVideo[],
  index = 0,
  queueTitle?: string,
): void {
  if (!videos[index]) return;
  navigation.push({ name: "watch", queue: videos, index, queueTitle });
}

/**
 * Each page/tab renders inside a layer. `onTop` is true while it is the page
 * on screen (players pause when it turns false); `active` additionally needs
 * no menu open over it (players ignore remote keys meant for the menu).
 */
export type Layer = {
  key: string;
  onTop: boolean;
  active: boolean;
  registerBack: (key: string, handler: (() => boolean) | null) => void;
};

export const LayerContext = createContext<Layer | null>(null);

export function useLayer(): Layer {
  const layer = useContext(LayerContext);
  if (!layer) throw new Error("useLayer outside of a Shell layer");
  return layer;
}

/**
 * Lets a page consume remote Back before the Shell pops it (the player hides
 * its controls first). Return true when handled. The Shell owns the only
 * BackHandler listener and asks the top layer, so a page that is covered can
 * never swallow Back.
 */
export function useBackInterceptor(handler: () => boolean): void {
  const layer = useLayer();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const { key, registerBack } = layer;
  useEffect(() => {
    registerBack(key, () => handlerRef.current());
    return () => registerBack(key, null);
  }, [key, registerBack]);
}

export type Overlay = {
  /** Shows a menu/dialog over everything; replaces any open one. */
  show: (content: ReactNode) => void;
  close: () => void;
};

export const OverlayContext = createContext<Overlay | null>(null);

export function useOverlay(): Overlay {
  const overlay = useContext(OverlayContext);
  if (!overlay) throw new Error("useOverlay outside of the Shell");
  return overlay;
}
