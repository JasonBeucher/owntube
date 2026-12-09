import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { loadPrefs } from "@/lib/prefs";
import { restoreSession, setSignedOutListener } from "@/lib/session";
import { Shell } from "@/Shell";
import { LoginScreen } from "@/screens/LoginScreen";
import { colors } from "@/theme";
import { ErrorBoundary } from "@/ui/ErrorBoundary";

type Phase = "booting" | "signedOut" | "signedIn";

export default function App() {
  const [phase, setPhase] = useState<Phase>("booting");

  useEffect(() => {
    setSignedOutListener(() => setPhase("signedOut"));
    Promise.all([restoreSession(), loadPrefs()])
      .then(([session]) =>
        setPhase(session.signedIn ? "signedIn" : "signedOut"),
      )
      .catch(() => setPhase("signedOut"));
    return () => setSignedOutListener(null);
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      {phase === "booting" ? (
        <ActivityIndicator
          style={styles.root}
          size="large"
          color={colors.brand}
        />
      ) : phase === "signedIn" ? (
        <ErrorBoundary>
          <Shell />
        </ErrorBoundary>
      ) : (
        <LoginScreen onSignedIn={() => setPhase("signedIn")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
