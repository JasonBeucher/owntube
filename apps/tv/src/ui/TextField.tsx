import { forwardRef, useImperativeHandle, useRef } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
} from "react-native";
import { colors, font, radius, space } from "@/theme";

export type TextFieldHandle = { focus: () => void };

/**
 * Text input for the remote: the D-pad lands on the outer surface (which draws
 * the focus ring) and OK opens the system keyboard on the inner input.
 */
export const TextField = forwardRef<
  TextFieldHandle,
  Omit<TextInputProps, "style"> & { hasTVPreferredFocus?: boolean }
>(function TextField({ hasTVPreferredFocus, ...inputProps }, ref) {
  const inputRef = useRef<TextInput>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }));
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={() => inputRef.current?.focus()}
      style={({ focused }) => [styles.field, focused && styles.fieldFocused]}
    >
      <TextInput
        ref={inputRef}
        {...inputProps}
        placeholderTextColor={colors.textDim}
        selectionColor={colors.brand}
        style={styles.input}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  field: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fieldFocused: { borderColor: colors.focus },
  input: { color: colors.text, fontSize: font.lg, paddingVertical: space.sm },
});
