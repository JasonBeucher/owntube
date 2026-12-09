import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TVFocusGuideView,
  View,
} from "react-native";
import { LOGO, LOGO_WORDMARK } from "@/assets";
import type { Tab } from "@/navigation";
import { colors, font, layout, radius, space } from "@/theme";
import type { IconName, PressableRef } from "@/ui/Button";

const ITEMS: { tab: Tab; label: string; icon: IconName }[] = [
  { tab: "search", label: "Search", icon: "magnify" },
  { tab: "home", label: "Home", icon: "home-variant-outline" },
  { tab: "shorts", label: "Shorts", icon: "lightning-bolt-outline" },
  {
    tab: "subscriptions",
    label: "Subscriptions",
    icon: "youtube-subscription",
  },
  { tab: "library", label: "Library", icon: "play-box-multiple-outline" },
  { tab: "settings", label: "Settings", icon: "cog-outline" },
];

export type SidebarHandle = { focusActive: () => void };

type Props = {
  active: Tab;
  badges: Partial<Record<Tab, number>>;
  onSelect: (tab: Tab) => void;
  onFocusChange: (focused: boolean) => void;
};

/**
 * Left rail. Collapsed to icons while browsing, expands over the content when
 * it holds focus. Entering it from the content always lands on the current
 * tab (guide destination), and selecting a tab moves focus into that tab.
 */
export const Sidebar = forwardRef<SidebarHandle, Props>(function Sidebar(
  { active, badges, onSelect, onFocusChange },
  ref,
) {
  const [expanded, setExpanded] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemRefs = useRef(new Map<Tab, PressableRef | null>());

  useImperativeHandle(ref, () => ({
    focusActive: () => itemRefs.current.get(active)?.requestTVFocus(),
  }));

  // focus-within: the timer absorbs the blur→focus gap between two rows.
  const handleFocus = () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    setExpanded(true);
    onFocusChange(true);
  };
  const handleBlur = () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = setTimeout(() => {
      setExpanded(false);
      onFocusChange(false);
    }, 80);
  };

  const activeRef = itemRefs.current.get(active);
  const destinations = useMemo(
    () => (activeRef ? [activeRef] : []),
    [activeRef],
  );

  return (
    <>
      {expanded ? <View style={styles.scrim} pointerEvents="none" /> : null}
      <View
        style={[
          styles.rail,
          { width: expanded ? layout.railExpandedWidth : layout.railWidth },
        ]}
      >
        <View style={styles.brand}>
          <Image
            source={expanded ? LOGO_WORDMARK : LOGO}
            style={expanded ? styles.wordmark : styles.logo}
            resizeMode="contain"
          />
        </View>
        <TVFocusGuideView destinations={destinations} style={styles.items}>
          {ITEMS.map((item) => {
            const selected = item.tab === active;
            const badge = badges[item.tab];
            return (
              <Pressable
                key={item.tab}
                ref={(node) => {
                  itemRefs.current.set(item.tab, node);
                }}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onPress={() => onSelect(item.tab)}
                accessibilityLabel={item.label}
                style={({ focused }) => [
                  styles.item,
                  selected && styles.itemSelected,
                  focused && styles.itemFocused,
                  item.tab === "settings" && styles.itemBottom,
                ]}
              >
                {({ focused }) => {
                  const tint = focused
                    ? colors.onFocus
                    : selected
                      ? colors.text
                      : colors.textMuted;
                  return (
                    <>
                      <View>
                        <MaterialCommunityIcons
                          name={item.icon}
                          size={24}
                          color={tint}
                        />
                        {badge ? <View style={styles.dot} /> : null}
                      </View>
                      {expanded ? (
                        <Text
                          style={[styles.label, { color: tint }]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                      ) : null}
                      {expanded && badge ? (
                        <Text style={styles.badge}>{badge}</Text>
                      ) : null}
                    </>
                  );
                }}
              </Pressable>
            );
          })}
        </TVFocusGuideView>
      </View>
    </>
  );
});

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9,
    backgroundColor: colors.scrim,
  },
  rail: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    zIndex: 10,
    paddingVertical: space.xl,
    paddingHorizontal: space.sm,
    backgroundColor: colors.background,
  },
  brand: { height: 40, justifyContent: "center", marginBottom: space.xl },
  logo: { width: 32, height: 32, alignSelf: "center" },
  wordmark: { width: 132, height: 28, marginLeft: space.sm },
  items: { flex: 1, gap: space.xs },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
  itemSelected: { backgroundColor: colors.surface },
  itemFocused: { backgroundColor: colors.focus },
  itemBottom: { marginTop: "auto" },
  label: { flex: 1, fontSize: font.lg, fontWeight: "600" },
  dot: {
    position: "absolute",
    top: -2,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.brand,
  },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    overflow: "hidden",
    textAlign: "center",
    backgroundColor: colors.brand,
    color: colors.onBrand,
    fontSize: font.sm,
    fontWeight: "800",
  },
});
