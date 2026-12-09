import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  clearCloudflareCredentials,
  getCloudflareCredentials,
  getInstanceUrl,
  setCloudflareCredentials,
} from "@/lib/session";
import { colors, font, space } from "@/theme";
import { Button } from "@/ui/Button";
import { TextField, type TextFieldHandle } from "@/ui/TextField";

export function CloudflareAccessForm({
  onSaved,
  onCancel,
}: {
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [savedCredentials] = useState(getCloudflareCredentials);
  const [clientId, setClientId] = useState(savedCredentials?.clientId ?? "");
  const [clientSecret, setClientSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const secretRef = useRef<TextFieldHandle>(null);

  const persist = async (remove = false) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      if (remove) await clearCloudflareCredentials();
      else await setCloudflareCredentials(clientId, clientSecret);
      onSaved();
    } catch {
      setError(
        "Couldn't save. Check both fields and use an HTTPS server, then try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.body}>
        Enter the service token authorized for this server in Cloudflare.
      </Text>
      <Text style={styles.server} numberOfLines={2}>
        {getInstanceUrl()}
      </Text>
      <TextField
        accessibilityLabel="Cloudflare Client ID"
        placeholder="Client ID"
        value={clientId}
        onChangeText={setClientId}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={512}
        returnKeyType="next"
        onSubmitEditing={() => secretRef.current?.focus()}
        hasTVPreferredFocus
      />
      <TextField
        ref={secretRef}
        accessibilityLabel="Cloudflare Client Secret"
        placeholder={savedCredentials ? "New Client Secret" : "Client Secret"}
        value={clientSecret}
        onChangeText={setClientSecret}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={512}
        returnKeyType="done"
        onSubmitEditing={() => {
          if (clientId.trim() && clientSecret.trim()) void persist();
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Button
          label="Save"
          variant="primary"
          loading={saving}
          disabled={!clientId.trim() || !clientSecret.trim()}
          onPress={() => void persist()}
        />
        <Button label="Cancel" disabled={saving} onPress={onCancel} />
        {savedCredentials ? (
          <Button
            label="Remove token"
            disabled={saving}
            onPress={() => void persist(true)}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  body: { color: colors.textMuted, fontSize: font.md },
  server: { color: colors.textMuted, fontSize: font.md, fontFamily: font.mono },
  error: { color: colors.danger, fontSize: font.md },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.md,
    marginTop: space.sm,
  },
});
