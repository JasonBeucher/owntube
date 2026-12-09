import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LOGO_WORDMARK } from "@/assets";
import { api, errorMessage } from "@/lib/api";
import { getInstanceUrl, setInstanceUrl, signIn } from "@/lib/session";
import { colors, font, radius, space } from "@/theme";
import { Button } from "@/ui/Button";
import { CloudflareAccessForm } from "@/ui/cloudflare-access-form";
import { TextField, type TextFieldHandle } from "@/ui/TextField";

const POLL_MS = 2000;

type Pairing =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "expired" }
  | {
      status: "ready";
      userCode: string;
      deviceCode: string;
      expiresAt: number;
      url: string;
      modules: { size: number; data: number[] };
    };

/**
 * Sign-in: scan the QR code with a phone already signed in to owntube (no
 * typing on the remote), or fall back to email and password. The instance is
 * editable here because a sideloaded APK can't be rebuilt per server.
 */
export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [pairing, setPairing] = useState<Pairing>({ status: "loading" });
  const [mode, setMode] = useState<"qr" | "password" | "cloudflare">("qr");
  const [instance, setInstance] = useState(getInstanceUrl());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingExit, setConfirmingExit] = useState(false);
  const passwordRef = useRef<TextFieldHandle>(null);
  // Only the latest pairing request may set the code: an older, slower one
  // would show a QR code the server no longer polls for.
  const pairingRequestRef = useRef(0);

  const startPairing = useCallback(() => {
    const request = ++pairingRequestRef.current;
    setPairing({ status: "loading" });
    api.auth.startDevicePairing
      .mutate()
      .then((result) => {
        if (request !== pairingRequestRef.current) return;
        const url = `${getInstanceUrl()}${result.verificationPath}`;
        const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
        setPairing({
          status: "ready",
          userCode: result.userCode,
          deviceCode: result.deviceCode,
          expiresAt: result.expiresAt,
          url,
          modules: { size: qr.modules.size, data: Array.from(qr.modules.data) },
        });
      })
      .catch((error: unknown) => {
        if (request !== pairingRequestRef.current) return;
        setPairing({ status: "error", message: errorMessage(error) });
      });
  }, []);

  useEffect(() => startPairing(), [startPairing]);

  // Back steps back as in the rest of the app: a connection form returns to
  // the QR code, the QR code asks before exiting, and Back again cancels.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (confirmingExit) setConfirmingExit(false);
        else if (mode !== "qr") setMode("qr");
        else setConfirmingExit(true);
        return true;
      },
    );
    return () => subscription.remove();
  }, [mode, confirmingExit]);

  useEffect(() => {
    if (pairing.status !== "ready") return;
    let active = true;
    const poll = () =>
      api.auth.pollDevicePairing
        .query({ userCode: pairing.userCode, deviceCode: pairing.deviceCode })
        .then(async (result) => {
          if (!active) return;
          if (result.status === "approved") {
            await signIn(result.token);
            onSignedIn();
          } else if (
            result.status === "expired" ||
            Date.now() > pairing.expiresAt
          ) {
            setPairing({ status: "expired" });
          }
        })
        .catch(() => undefined);
    const timer = setInterval(poll, POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pairing, onSignedIn]);

  const saveInstance = () =>
    setInstanceUrl(instance).then((saved) => {
      setInstance(saved);
      startPairing();
    });

  const submit = () => {
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    api.auth.deviceLogin
      .mutate({ email: email.trim(), password })
      .then((result) => signIn(result.token))
      .then(onSignedIn)
      .catch((error: unknown) => {
        setFormError(errorMessage(error));
        setSubmitting(false);
      });
  };

  return (
    <View style={styles.screen}>
      <Image source={LOGO_WORDMARK} style={styles.logo} resizeMode="contain" />
      <View style={styles.panel}>
        {confirmingExit ? (
          <View style={styles.form}>
            <Text style={styles.title}>Exit owntube?</Text>
            {/* Cancel first: focus that falls back in tree order lands on it. */}
            <View style={styles.actions}>
              <Button
                label="Cancel"
                icon="close"
                variant="primary"
                hasTVPreferredFocus
                onPress={() => setConfirmingExit(false)}
              />
              <Button
                label="Exit"
                icon="check"
                onPress={() => BackHandler.exitApp()}
              />
            </View>
          </View>
        ) : mode === "cloudflare" ? (
          <View style={styles.form}>
            <Text style={styles.title}>Cloudflare Access</Text>
            <CloudflareAccessForm
              onSaved={() => {
                setMode("qr");
                startPairing();
              }}
              onCancel={() => setMode("qr")}
            />
          </View>
        ) : mode === "qr" ? (
          <View style={styles.qrLayout}>
            <View style={styles.qrFrame}>
              {pairing.status === "ready" ? (
                <QrMatrix modules={pairing.modules} />
              ) : pairing.status === "loading" ? (
                <ActivityIndicator color={colors.brand} size="large" />
              ) : (
                <Text style={styles.qrMessage}>
                  {pairing.status === "expired"
                    ? "Code expired"
                    : "Can't reach the server"}
                </Text>
              )}
            </View>
            <View style={styles.qrText}>
              <Text style={styles.title}>Sign in with your phone</Text>
              <Text style={styles.body}>
                Scan the code with a phone signed in to owntube, then approve
                this TV.
              </Text>
              {pairing.status === "ready" ? (
                <>
                  <Text style={styles.label}>Or open</Text>
                  <Text style={styles.mono}>
                    {pairing.url.replace(/\?.*$/, "")}
                  </Text>
                  <Text style={styles.label}>and enter</Text>
                  <Text style={styles.code}>{pairing.userCode}</Text>
                </>
              ) : pairing.status === "error" ? (
                <Text style={styles.error}>{pairing.message}</Text>
              ) : null}
              <View style={styles.actions}>
                {pairing.status === "ready" ||
                pairing.status === "loading" ? null : (
                  <Button
                    label="New code"
                    icon="refresh"
                    variant="primary"
                    hasTVPreferredFocus
                    onPress={startPairing}
                  />
                )}
                <Button
                  label="Use email and password"
                  icon="form-textbox-password"
                  hasTVPreferredFocus={
                    pairing.status === "ready" || pairing.status === "loading"
                  }
                  onPress={() => setMode("password")}
                />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.title}>Sign in with email</Text>
            <TextField
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              hasTVPreferredFocus
            />
            <TextField
              ref={passwordRef}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              returnKeyType="done"
              onSubmitEditing={submit}
            />
            {formError ? <Text style={styles.error}>{formError}</Text> : null}
            <View style={styles.actions}>
              <Button
                label="Sign in"
                variant="primary"
                loading={submitting}
                disabled={!email.trim() || password.length < 8}
                onPress={submit}
              />
              <Button
                label="Use QR code instead"
                icon="qrcode"
                onPress={() => setMode("qr")}
              />
            </View>
          </View>
        )}
      </View>

      <View style={styles.instance}>
        <Text style={styles.label}>Server</Text>
        <View style={styles.instanceField}>
          <TextField
            value={instance}
            onChangeText={setInstance}
            placeholder="http://192.168.1.10:3000"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onSubmitEditing={saveInstance}
          />
        </View>
        <Button label="Connect" icon="lan-connect" onPress={saveInstance} />
        <Button
          label="Cloudflare Access"
          icon="shield-lock-outline"
          onPress={() => setMode("cloudflare")}
        />
      </View>
    </View>
  );
}

function QrMatrix({ modules }: { modules: { size: number; data: number[] } }) {
  const rows = Array.from({ length: modules.size }, (_, row) => row);
  return (
    <View style={styles.qr}>
      {rows.map((row) => (
        <View key={`row-${row}`} style={styles.qrRow}>
          {rows.map((column) => (
            <View
              key={`cell-${row}-${column}`}
              style={[
                styles.qrCell,
                modules.data[row * modules.size + column] === 1 &&
                  styles.qrDark,
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xl,
    backgroundColor: colors.background,
  },
  logo: { width: 180, height: 40 },
  panel: {
    width: 760,
    padding: space.xxl,
    borderRadius: radius.lg,
    backgroundColor: colors.backgroundRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  qrLayout: { flexDirection: "row", gap: space.xxl, alignItems: "center" },
  qrFrame: {
    width: 240,
    height: 240,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: "hsl(0, 0%, 100%)",
  },
  qrMessage: { color: colors.onFocus, fontSize: font.lg, fontWeight: "700" },
  qr: { width: 216, height: 216 },
  qrRow: { flex: 1, flexDirection: "row" },
  qrCell: { flex: 1 },
  qrDark: { backgroundColor: "hsl(0, 0%, 0%)" },
  qrText: { flex: 1, gap: space.sm },
  title: { color: colors.text, fontSize: font.xl, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: font.md, lineHeight: 20 },
  label: {
    color: colors.textDim,
    fontSize: font.sm,
    fontWeight: "700",
    textTransform: "uppercase",
    marginTop: space.xs,
  },
  mono: { color: colors.text, fontSize: font.md, fontFamily: font.mono },
  code: {
    color: colors.text,
    fontSize: font.xxl,
    fontWeight: "800",
    fontFamily: font.mono,
    letterSpacing: 4,
  },
  error: { color: colors.danger, fontSize: font.md },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.md,
    marginTop: space.md,
  },
  form: { gap: space.md },
  instance: {
    width: 760,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  instanceField: { flex: 1 },
});
