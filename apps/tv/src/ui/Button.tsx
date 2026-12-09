import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentRef, Ref } from "react";
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { colors, font, radius, space } from "@/theme";

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export type PressableRef = ComponentRef<typeof Pressable>;

type ButtonProps = {
  label?: string;
  icon?: IconName;
  variant?: "primary" | "secondary" | "ghost";
  /** Toggle state (liked, subscribed…): tinted brand when not focused. */
  active?: boolean;
  disabled?: boolean;
  loading?: boolean;
  hasTVPreferredFocus?: boolean;
  onPress?: () => void;
  onFocus?: () => void;
  style?: StyleProp<ViewStyle>;
  pressableRef?: Ref<PressableRef>;
};

/** Pill button. Focus inverts it to a light pill — the clearest TV cue. */
export function Button({
  label,
  icon,
  variant = "secondary",
  active = false,
  disabled = false,
  loading = false,
  hasTVPreferredFocus,
  onPress,
  onFocus,
  style,
  pressableRef,
}: ButtonProps) {
  return (
    <Pressable
      ref={pressableRef}
      disabled={disabled}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={loading ? undefined : onPress}
      onFocus={onFocus}
      style={({ focused }) => [
        styles.button,
        variant === "primary" && styles.primary,
        variant === "ghost" && styles.ghost,
        active && styles.active,
        focused && styles.focused,
        disabled && styles.disabled,
        style,
      ]}
    >
      {({ focused }) => {
        const tint = focused
          ? colors.onFocus
          : variant === "primary"
            ? colors.onBrand
            : active
              ? colors.brand
              : colors.text;
        return (
          <>
            {loading ? (
              <ActivityIndicator size="small" color={tint} />
            ) : icon ? (
              <MaterialCommunityIcons name={icon} size={20} color={tint} />
            ) : null}
            {label ? (
              <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
                {label}
              </Text>
            ) : null}
          </>
        );
      }}
    </Pressable>
  );
}

type IconButtonProps = {
  icon: IconName;
  /** Shown under the button while focused (YouTube TV player style). */
  label: string;
  size?: "md" | "lg";
  active?: boolean;
  disabled?: boolean;
  hasTVPreferredFocus?: boolean;
  onPress: () => void;
  onFocus?: () => void;
  pressableRef?: Ref<PressableRef>;
};

export function IconButton({
  icon,
  label,
  size = "md",
  active = false,
  disabled = false,
  hasTVPreferredFocus,
  onPress,
  onFocus,
  pressableRef,
}: IconButtonProps) {
  const diameter = size === "lg" ? 60 : 46;
  return (
    <Pressable
      ref={pressableRef}
      disabled={disabled}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      onFocus={onFocus}
      accessibilityLabel={label}
      style={styles.iconWrap}
    >
      {({ focused }) => (
        <>
          <View
            style={[
              styles.iconCircle,
              { width: diameter, height: diameter },
              active && styles.active,
              focused && styles.focused,
              disabled && styles.disabled,
            ]}
          >
            <MaterialCommunityIcons
              name={icon}
              size={size === "lg" ? 32 : 24}
              color={
                focused ? colors.onFocus : active ? colors.brand : colors.text
              }
            />
          </View>
          <Text
            style={[styles.iconLabel, !focused && styles.iconLabelHidden]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    minHeight: 42,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  primary: { backgroundColor: colors.brand },
  ghost: { backgroundColor: "transparent" },
  active: { backgroundColor: colors.brandSoft },
  focused: {
    backgroundColor: colors.focus,
    transform: [{ scale: 1.06 }],
  },
  disabled: { opacity: 0.4 },
  label: { fontSize: font.md, fontWeight: "700" },
  iconWrap: { alignItems: "center", gap: space.xs, minWidth: 64 },
  iconCircle: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
  },
  iconLabel: {
    color: colors.text,
    fontSize: font.xs,
    fontWeight: "600",
  },
  iconLabelHidden: { opacity: 0 },
});
