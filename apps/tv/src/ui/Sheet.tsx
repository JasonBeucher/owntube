import { MaterialCommunityIcons } from "@expo/vector-icons";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { pressUnlessLongPressed } from "@/lib/remote";
import { useOverlay } from "@/navigation";
import { colors, font, radius, space } from "@/theme";
import { Button, type IconName } from "@/ui/Button";
import { Keyboard } from "@/ui/Keyboard";

/**
 * Side panel drawn by the Shell's overlay host (which traps focus inside and
 * closes it on Back). Every sheet ends up with at least one focusable row.
 */
export function Sheet({
  title,
  subtitle,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <View style={[styles.sheet, wide && styles.sheetWide]}>
      <Text style={styles.title} numberOfLines={2}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export type MenuItem = {
  /** Row identity when labels can repeat (caption tracks) or change. */
  id?: string;
  label: string;
  icon?: IconName;
  /** Secondary text on the right (current value of a setting). */
  detail?: string;
  selected?: boolean;
  destructive?: boolean;
  onSelect: () => void;
};

export function MenuRow({
  item,
  hasTVPreferredFocus,
  onPress,
}: {
  item: MenuItem;
  hasTVPreferredFocus?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      // The menu a long press opens takes focus before OK is released.
      onPress={pressUnlessLongPressed(onPress)}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={({ focused }) => [styles.row, focused && styles.rowFocused]}
    >
      {({ focused }) => {
        const tint = focused
          ? colors.onFocus
          : item.destructive
            ? colors.danger
            : colors.text;
        return (
          <>
            {item.icon ? (
              <MaterialCommunityIcons name={item.icon} size={22} color={tint} />
            ) : null}
            <Text style={[styles.rowLabel, { color: tint }]} numberOfLines={2}>
              {item.label}
            </Text>
            {item.detail ? (
              <Text
                style={[styles.rowDetail, focused && styles.rowDetailFocused]}
                numberOfLines={1}
              >
                {item.detail}
              </Text>
            ) : null}
            {item.selected ? (
              <MaterialCommunityIcons
                name="check"
                size={22}
                color={focused ? colors.onFocus : colors.brand}
              />
            ) : null}
          </>
        );
      }}
    </Pressable>
  );
}

export function MenuSheet({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle?: string;
  items: MenuItem[];
}) {
  const overlay = useOverlay();
  const preferred = Math.max(
    0,
    items.findIndex((item) => item.selected),
  );
  return (
    <Sheet title={title} subtitle={subtitle}>
      {items.map((item, index) => (
        <MenuRow
          key={item.id ?? item.label}
          item={item}
          hasTVPreferredFocus={index === preferred}
          onPress={() => {
            // Closing first is safe for handlers that open another sheet:
            // both updates batch and the new sheet wins.
            overlay.close();
            item.onSelect();
          }}
        />
      ))}
    </Sheet>
  );
}

export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  destructive,
  onConfirm,
}: {
  title: string;
  message?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  const overlay = useOverlay();
  return (
    <Sheet title={title} subtitle={message}>
      <MenuRow
        item={{
          label: confirmLabel,
          icon: destructive ? "alert-circle-outline" : "check",
          destructive,
          onSelect: onConfirm,
        }}
        onPress={() => {
          overlay.close();
          onConfirm();
        }}
      />
      <MenuRow
        item={{ label: "Cancel", icon: "close", onSelect: overlay.close }}
        hasTVPreferredFocus
        onPress={overlay.close}
      />
    </Sheet>
  );
}

export function TextEntrySheet({
  title,
  initialValue = "",
  placeholder,
  layout = "text",
  submitLabel = "Done",
  onSubmit,
}: {
  title: string;
  initialValue?: string;
  placeholder?: string;
  layout?: "text" | "url";
  submitLabel?: string;
  onSubmit: (value: string) => void;
}) {
  const overlay = useOverlay();
  const [value, setValue] = useState(initialValue);
  const canSubmit = value.trim().length > 0;
  return (
    <Sheet title={title} wide>
      <View style={styles.entryField}>
        <Text
          style={[styles.entryText, !value && styles.entryPlaceholder]}
          numberOfLines={2}
        >
          {value || placeholder || " "}
        </Text>
      </View>
      <Keyboard
        value={value}
        onChange={setValue}
        layout={layout}
        hasTVPreferredFocus
      />
      <View style={styles.entryActions}>
        <Button
          label={submitLabel}
          variant="primary"
          disabled={!canSubmit}
          onPress={() => {
            overlay.close();
            onSubmit(value.trim());
          }}
        />
        <Button label="Cancel" onPress={overlay.close} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: 380,
    paddingTop: space.xxl,
    paddingHorizontal: space.xl,
    backgroundColor: colors.backgroundRaised,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    gap: space.xs,
  },
  sheetWide: { width: 440 },
  title: { color: colors.text, fontSize: font.xl, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: font.md },
  body: { flex: 1, marginTop: space.md },
  bodyContent: { gap: space.xs, paddingBottom: space.xxl },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
  },
  rowFocused: { backgroundColor: colors.focus },
  rowLabel: { flex: 1, fontSize: font.lg, fontWeight: "600" },
  rowDetail: { color: colors.textMuted, fontSize: font.md, maxWidth: 140 },
  rowDetailFocused: { color: colors.onFocus },
  entryField: {
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    marginBottom: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  entryText: { color: colors.text, fontSize: font.lg },
  entryPlaceholder: { color: colors.textDim },
  entryActions: { flexDirection: "row", gap: space.md, marginTop: space.lg },
});
