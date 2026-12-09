import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BackHandler, Linking, StyleSheet, View } from "react-native";
import { api } from "@/lib/api";
import { linkedVideo } from "@/lib/deep-link";
import { useQuery } from "@/lib/query";
import {
  releaseLongPress,
  triggerLongPress,
  useRemoteKeys,
} from "@/lib/remote";
import {
  type Layer,
  LayerContext,
  type Navigation,
  NavigationContext,
  type Overlay,
  OverlayContext,
  type Route,
  type Tab,
} from "@/navigation";
import { WatchScreen } from "@/player/WatchScreen";
import { ChannelScreen } from "@/screens/ChannelScreen";
import { ChannelsScreen } from "@/screens/ChannelsScreen";
import { HomeScreen } from "@/screens/HomeScreen";
import { LibraryScreen } from "@/screens/LibraryScreen";
import { ListScreen } from "@/screens/ListScreen";
import { SearchScreen } from "@/screens/SearchScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { ShortsPlayer, ShortsTab } from "@/screens/ShortsScreen";
import { SubscriptionsScreen } from "@/screens/SubscriptionsScreen";
import { colors, layout } from "@/theme";
import { ErrorBoundary } from "@/ui/ErrorBoundary";
import { FocusLayer, type FocusLayerHandle } from "@/ui/focus-layer";
import { ConfirmSheet } from "@/ui/Sheet";
import { Sidebar, type SidebarHandle } from "@/ui/Sidebar";
import { ToastHost } from "@/ui/toast";

type StackEntry = { key: string; route: Route };

const UNSEEN_POLL_MS = 120_000;
let routeSequence = 0;

/**
 * App frame: tab screens beside the left rail, full-screen pages stacked over
 * them, and one overlay slot for menus/dialogs on top of everything.
 *
 * Focus contract (why nothing can trap the user):
 * - every page and the overlay is a trapping FocusLayer, so the D-pad never
 *   leaks to something hidden underneath;
 * - remote Back has a single listener here and always does something: close
 *   the overlay, let the top page intercept (player hides controls), pop the
 *   page, move to the rail, go Home, then offer to exit;
 * - visited tabs stay mounted so returning keeps scroll position and focus.
 */
export function Shell() {
  const [tab, setTabState] = useState<Tab>("home");
  const [mountedTabs, setMountedTabs] = useState<Tab[]>(["home"]);
  const [stack, setStack] = useState<StackEntry[]>([]);
  const [overlay, setOverlay] = useState<{ key: number; node: ReactNode }>();
  const sidebarRef = useRef<SidebarHandle>(null);
  const tabLayers = useRef(new Map<Tab, FocusLayerHandle | null>());
  const sidebarFocusedRef = useRef(false);
  // Set while Back from the rail switches to Home: the rail keeps focus.
  const railKeepsFocusRef = useRef(false);
  const backHandlers = useRef(new Map<string, () => boolean>());

  const unseen = useQuery(
    () => api.friends.unseenCount.query(),
    [],
    ["shares"],
  );
  const { refetch: refetchUnseen } = unseen;
  useEffect(() => {
    const timer = setInterval(refetchUnseen, UNSEEN_POLL_MS);
    return () => clearInterval(timer);
  }, [refetchUnseen]);

  const setTab = useCallback((next: Tab) => {
    setStack([]);
    setTabState(next);
    setMountedTabs((mounted) =>
      mounted.includes(next) ? mounted : [...mounted, next],
    );
  }, []);

  const navigation: Navigation = useMemo(
    () => ({
      tab,
      setTab,
      push: (route) =>
        setStack((current) => [
          ...current,
          { key: `route-${++routeSequence}`, route },
        ]),
      pop: () => setStack((current) => current.slice(0, -1)),
    }),
    [tab, setTab],
  );

  // Opened from outside on one video (tube.own.tv://watch/<id>, see lib/deep-link): play it over the current page.
  // Registered once; the navigation is read through a ref so a tab change never replays the launch link.
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  useEffect(() => {
    const open = (url: string | null) => {
      const video = linkedVideo(url);
      if (video) navigationRef.current.push({ name: "watch", queue: [video], index: 0 });
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const subscription = Linking.addEventListener("url", ({ url }) => open(url));
    return () => subscription.remove();
  }, []);

  const overlayApi: Overlay = useMemo(
    () => ({
      show: (node) => setOverlay({ key: ++routeSequence, node }),
      close: () => setOverlay(undefined),
    }),
    [],
  );

  useRemoteKeys(
    (key) => {
      if (key === "longSelect") triggerLongPress();
    },
    (key) => {
      if (key === "longSelect") releaseLongPress();
    },
  );

  const registerBack = useCallback(
    (key: string, handler: (() => boolean) | null) => {
      if (handler) backHandlers.current.set(key, handler);
      else backHandlers.current.delete(key);
    },
    [],
  );

  // Read by the single Back listener, which is registered once so no other
  // listener can ever end up ahead of it.
  const stateRef = useRef({ tab, stack, overlay });
  stateRef.current = { tab, stack, overlay };

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        const {
          tab: currentTab,
          stack: currentStack,
          overlay: open,
        } = stateRef.current;
        if (open) {
          setOverlay(undefined);
          return true;
        }
        const top = currentStack[currentStack.length - 1];
        const layerKey = top ? top.key : `tab-${currentTab}`;
        if (backHandlers.current.get(layerKey)?.()) return true;
        if (top) {
          setStack((current) => current.slice(0, -1));
          return true;
        }
        if (!sidebarFocusedRef.current) {
          sidebarRef.current?.focusActive();
          return true;
        }
        if (currentTab !== "home") {
          // One step: Home shows behind the rail, which moves to Home and
          // keeps focus, so the next Back offers to exit.
          railKeepsFocusRef.current = true;
          setTab("home");
          return true;
        }
        setOverlay({
          key: ++routeSequence,
          node: (
            <ConfirmSheet
              title="Exit owntube?"
              confirmLabel="Exit"
              onConfirm={() => BackHandler.exitApp()}
            />
          ),
        });
        return true;
      },
    );
    return () => subscription.remove();
  }, [setTab]);

  // Runs after the tab layer skipped its focus claim (child effects first).
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on tab switches
  useEffect(() => {
    if (!railKeepsFocusRef.current) return;
    railKeepsFocusRef.current = false;
    sidebarRef.current?.focusActive();
  }, [tab]);

  const topKey = stack[stack.length - 1]?.key;

  return (
    <NavigationContext.Provider value={navigation}>
      <OverlayContext.Provider value={overlayApi}>
        <View style={styles.root}>
          {/* Child order is focus order, zIndex is drawing order. When the
              focused view disappears (player controls hiding, a page
              closing), Android hands focus to the first focusable view in
              tree order — so the topmost layer is rendered first, and lost
              focus always lands on what is actually on screen, never on a
              card hidden underneath. */}
          {overlay ? (
            <FocusLayer key={overlay.key} active trap style={styles.overlay}>
              <ScreenLayerProvider
                layer={{
                  key: "overlay",
                  onTop: true,
                  active: true,
                  registerBack,
                }}
              >
                <View style={styles.overlayScrim} />
                {overlay.node}
              </ScreenLayerProvider>
            </FocusLayer>
          ) : null}

          {stack
            .map(({ key, route }, depth) => {
              const isTop = key === topKey;
              return (
                <FocusLayer
                  key={key}
                  active={isTop && !overlay}
                  trap
                  style={[styles.page, { zIndex: 20 + depth }]}
                >
                  <ScreenLayerProvider
                    layer={{
                      key,
                      onTop: isTop,
                      active: isTop && !overlay,
                      registerBack,
                    }}
                  >
                    <ErrorBoundary>
                      <RouteScreen route={route} />
                    </ErrorBoundary>
                  </ScreenLayerProvider>
                </FocusLayer>
              );
            })
            .reverse()}

          {/* Tabs stay laid out under pages: hiding them would re-layout
              every shelf and reset its scroll position. */}
          <View style={styles.base}>
            <View style={styles.content}>
              {mountedTabs.map((key) => {
                const layerActive =
                  key === tab && stack.length === 0 && !overlay;
                return (
                  <FocusLayer
                    key={key}
                    ref={(handle) => {
                      tabLayers.current.set(key, handle);
                    }}
                    visible={key === tab}
                    active={layerActive}
                    claimFocus={!railKeepsFocusRef.current}
                    trap="vertical"
                  >
                    <ScreenLayerProvider
                      layer={{
                        key: `tab-${key}`,
                        onTop: key === tab && stack.length === 0,
                        active: layerActive,
                        registerBack,
                      }}
                    >
                      <ErrorBoundary>
                        <TabScreen tab={key} />
                      </ErrorBoundary>
                    </ScreenLayerProvider>
                  </FocusLayer>
                );
              })}
            </View>
            <Sidebar
              ref={sidebarRef}
              active={tab}
              badges={{ library: unseen.data?.count }}
              onSelect={(next) => {
                setTab(next);
                // Re-selecting the current tab doesn't re-activate its layer,
                // so focus is moved into the content explicitly.
                setTimeout(() => tabLayers.current.get(next)?.focus(), 0);
              }}
              onFocusChange={(focused) => {
                sidebarFocusedRef.current = focused;
              }}
            />
          </View>
          <ToastHost />
        </View>
      </OverlayContext.Provider>
    </NavigationContext.Provider>
  );
}

const TabScreen = memo(function TabScreen({ tab }: { tab: Tab }): ReactNode {
  switch (tab) {
    case "search":
      return <SearchScreen />;
    case "home":
      return <HomeScreen />;
    case "shorts":
      return <ShortsTab />;
    case "subscriptions":
      return <SubscriptionsScreen />;
    case "library":
      return <LibraryScreen />;
    case "settings":
      return <SettingsScreen />;
  }
});

const RouteScreen = memo(function RouteScreen({
  route,
}: {
  route: Route;
}): ReactNode {
  switch (route.name) {
    case "watch":
      return (
        <WatchScreen
          queue={route.queue}
          startIndex={route.index}
          queueTitle={route.queueTitle}
        />
      );
    case "channel":
      return (
        <ChannelScreen
          channelId={route.channelId}
          channelName={route.channelName}
        />
      );
    case "list":
      return <ListScreen source={route.source} title={route.title} />;
    case "channels":
      return <ChannelsScreen />;
    case "shorts":
      return (
        <ShortsPlayer initialVideos={route.videos} startIndex={route.index} />
      );
  }
});

function ScreenLayerProvider({
  layer,
  children,
}: {
  layer: Layer;
  children: ReactNode;
}) {
  const { key, onTop, active, registerBack } = layer;
  const value = useMemo(
    () => ({ key, onTop, active, registerBack }),
    [key, onTop, active, registerBack],
  );
  return (
    <LayerContext.Provider value={value}>{children}</LayerContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  base: { ...StyleSheet.absoluteFillObject, zIndex: 0 },
  content: { flex: 1, marginLeft: layout.railWidth },
  page: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.background,
  },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 50 },
  overlayScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
});
