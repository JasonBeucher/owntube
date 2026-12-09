import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  memo,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  StyleSheet,
  Keyboard as SystemKeyboard,
  Text,
  TextInput,
  View,
} from "react-native";
import { useInitialFocus } from "@/lib/remote";
import { colors, font, radius, space } from "@/theme";
import type { IconName, PressableRef } from "@/ui/Button";

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");
const DIGITS = "1234567890".split("");
const LAYOUTS = {
  search: [...LETTERS, ...DIGITS, "'", "-"],
  text: [...LETTERS, ...DIGITS, "'", "-", ".", "!", "?", "&"],
  url: [
    ...LETTERS,
    ...DIGITS,
    ".",
    ":",
    "/",
    "-",
    "_",
    "@",
    "?",
    "=",
    "&",
    "%",
  ],
} as const;
const COLUMNS = 8;

type Props = {
  value: string;
  onChange: (value: string) => void;
  layout?: keyof typeof LAYOUTS;
  hasTVPreferredFocus?: boolean;
};

/**
 * On-screen keyboard driven by the D-pad, like YouTube TV's. The keyboard key
 * hands off to the system IME, which on Android TV also offers voice input.
 */
export function Keyboard({
  value,
  onChange,
  layout = "search",
  hasTVPreferredFocus,
}: Props) {
  const initialFocus = useInitialFocus();
  const [upper, setUpper] = useState(false);
  // The IME input only exists while summoned: mounted all the time, the
  // invisible field sat next to the first key and swallowed D-pad Left.
  const [imeOpen, setImeOpen] = useState(false);
  const imeKeyRef = useRef<PressableRef>(null);
  const latest = useRef({ value, upper, onChange });
  latest.current = { value, upper, onChange };
  const handleAction = useCallback((action: string) => {
    const current = latest.current;
    if (action === ":shift") {
      current.upper = !current.upper;
      setUpper(current.upper);
      return;
    }
    if (action === ":ime") {
      setImeOpen(true);
      return;
    }
    const next =
      action === ":clear"
        ? ""
        : action === ":delete"
          ? current.value.slice(0, -1)
          : current.value + (current.upper ? action.toUpperCase() : action);
    current.value = next;
    current.onChange(next);
  }, []);

  // Dismissing the IME with Back leaves focus on the invisible field, where
  // the D-pad does nothing; drop the field and put focus back on the key.
  useEffect(() => {
    if (!imeOpen) return;
    const subscription = SystemKeyboard.addListener("keyboardDidHide", () => {
      setImeOpen(false);
      setTimeout(() => imeKeyRef.current?.requestTVFocus(), 0);
    });
    return () => subscription.remove();
  }, [imeOpen]);
  const keys = LAYOUTS[layout];
  const rows: string[][] = [];
  for (let i = 0; i < keys.length; i += COLUMNS) {
    rows.push(keys.slice(i, i + COLUMNS));
  }

  return (
    <View style={styles.keyboard}>
      {rows.map((row, rowIndex) => (
        <View key={row.join("")} style={styles.row}>
          {row.map((key, keyIndex) => (
            <Key
              key={key}
              label={upper ? key.toUpperCase() : key}
              action={key}
              onAction={handleAction}
              hasTVPreferredFocus={
                initialFocus &&
                hasTVPreferredFocus &&
                rowIndex === 0 &&
                keyIndex === 0
              }
            />
          ))}
        </View>
      ))}
      <View style={styles.row}>
        <Key
          wide
          icon="keyboard-space"
          label="Space"
          action=" "
          onAction={handleAction}
        />
        <Key
          icon="backspace-outline"
          label="Delete"
          action=":delete"
          onAction={handleAction}
        />
        <Key
          icon="close"
          label="Clear"
          action=":clear"
          onAction={handleAction}
        />
        {layout !== "search" ? (
          <Key
            icon={upper ? "apple-keyboard-caps" : "arrow-up-bold-outline"}
            label="Shift"
            active={upper}
            action=":shift"
            onAction={handleAction}
          />
        ) : null}
        <Key
          pressableRef={imeKeyRef}
          icon="keyboard-outline"
          label="System keyboard"
          action=":ime"
          onAction={handleAction}
        />
      </View>
      {imeOpen ? (
        <TextInput
          autoFocus
          value={value}
          onChangeText={onChange}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={layout === "url" ? "url" : "default"}
          style={styles.ime}
          onSubmitEditing={() => SystemKeyboard.dismiss()}
        />
      ) : null}
    </View>
  );
}

const Key = memo(function Key({
  label,
  icon,
  wide,
  active,
  hasTVPreferredFocus,
  pressableRef,
  action,
  onAction,
}: {
  label: string;
  icon?: IconName;
  wide?: boolean;
  active?: boolean;
  hasTVPreferredFocus?: boolean;
  pressableRef?: Ref<PressableRef>;
  action: string;
  onAction: (action: string) => void;
}) {
  return (
    <Pressable
      ref={pressableRef}
      onPress={() => onAction(action)}
      hasTVPreferredFocus={hasTVPreferredFocus}
      accessibilityLabel={label}
      style={({ focused }) => [
        styles.key,
        wide && styles.wide,
        active && styles.active,
        focused && styles.focused,
      ]}
    >
      {({ focused }) =>
        icon ? (
          <MaterialCommunityIcons
            name={icon}
            size={20}
            color={focused ? colors.onFocus : colors.text}
          />
        ) : (
          <Text style={[styles.label, focused && styles.labelFocused]}>
            {label}
          </Text>
        )
      }
    </Pressable>
  );
});

const KEY_SIZE = 36;

const styles = StyleSheet.create({
  keyboard: { gap: space.xs },
  row: { flexDirection: "row", gap: space.xs },
  key: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  wide: { width: KEY_SIZE * 2 + space.xs },
  active: { backgroundColor: colors.brandSoft },
  focused: { backgroundColor: colors.focus, transform: [{ scale: 1.1 }] },
  label: { color: colors.text, fontSize: font.lg, fontWeight: "600" },
  labelFocused: { color: colors.onFocus },
  ime: { position: "absolute", width: 1, height: 1, opacity: 0, left: -10 },
});
