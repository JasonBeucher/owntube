import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, font, radius, space } from "@/theme";

const TOAST_MS = 2600;

let showToast: ((message: string) => void) | null = null;

/** Non-focusable confirmation ("Saved to Watch later") — never steals focus. */
export function toast(message: string): void {
  showToast?.(message);
}

export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    showToast = setMessage;
    return () => {
      showToast = null;
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [message]);

  if (!message) return null;
  return (
    <View style={styles.wrap} pointerEvents="none">
      <Text style={styles.toast}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: space.xxl,
    alignItems: "center",
    zIndex: 100,
  },
  toast: {
    color: colors.onFocus,
    backgroundColor: colors.focus,
    fontSize: font.md,
    fontWeight: "700",
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
});
