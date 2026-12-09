import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useInitialFocus } from "@/lib/remote";
import { colors, font, space } from "@/theme";
import { Button, type IconName } from "@/ui/Button";
import { toast } from "@/ui/toast";

/**
 * Pushed pages pass an action (Back): with nothing focusable on the page,
 * focus would stay on the hidden tab underneath.
 */
export function Loading({
  label,
  action,
}: {
  label?: string;
  action?: { label: string; onPress: () => void };
}) {
  const initialFocus = useInitialFocus();
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.brand} />
      {label ? <Text style={styles.message}>{label}</Text> : null}
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          hasTVPreferredFocus={initialFocus}
        />
      ) : null}
    </View>
  );
}

/**
 * A failed background refresh keeps the rows already on screen (lib/query.ts):
 * the full ErrorState is only for screens with nothing to show, otherwise the
 * failure is reported here.
 */
export function useRefreshErrorToast(
  error: string | null,
  hasData: boolean,
): void {
  useEffect(() => {
    if (error && hasData) toast(error);
  }, [error, hasData]);
}

/**
 * Every failure state carries a focusable action, so the remote always has
 * somewhere to go and Back is never the only way out.
 */
export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry: () => void;
}) {
  const initialFocus = useInitialFocus();
  return (
    <View style={styles.center}>
      <MaterialCommunityIcons
        name="cloud-alert"
        size={44}
        color={colors.textMuted}
      />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      <Button
        label="Try again"
        icon="refresh"
        variant="primary"
        onPress={onRetry}
        hasTVPreferredFocus={initialFocus}
      />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
}) {
  const initialFocus = useInitialFocus();
  return (
    <View style={styles.center}>
      <MaterialCommunityIcons name={icon} size={44} color={colors.textMuted} />
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action ? (
        <Button
          label={action.label}
          variant="primary"
          onPress={action.onPress}
          hasTVPreferredFocus={initialFocus}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
    padding: space.xxl,
  },
  title: {
    color: colors.text,
    fontSize: font.xl,
    fontWeight: "700",
    textAlign: "center",
  },
  message: {
    color: colors.textMuted,
    fontSize: font.md,
    textAlign: "center",
    maxWidth: 520,
  },
});
