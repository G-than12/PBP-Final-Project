import React, { useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { getConfiguredSupabaseUrl } from "../src/lib/supabase";
import { getCurrentSupabaseUser } from "../src/services/supabaseSync";
import { showNeoToast } from "../src/store/useToastStore";
import {
  hasOAuthCallbackUrl,
  isPasswordRecoveryPending,
  runFullCloudSync,
} from "../src/services/cloudSyncCoordinator";

export default function SplashScreen() {
  const router = useRouter();
  const isOnboarded = useSimpanInStore((state) => state.isOnboarded);
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (!active) return;
      if (isPasswordRecoveryPending()) {
        router.replace("/auth?recovery=1");
        return;
      }
      if (hasOAuthCallbackUrl()) {
        try {
          const user = await getCurrentSupabaseUser();
          if (user) {
            const store = useSimpanInStore.getState();
            if (!store.isOnboarded) store.setOnboarded(true);
            store.prepareWorkspaceForAuthenticatedUser(
              user.id,
              getConfiguredSupabaseUrl()
            );
            store.setCloudSync(true);
            await runFullCloudSync({ enableCloudSync: true });
            showNeoToast({
              message: user.email
                ? `Berhasil masuk (${user.email})`
                : "Berhasil masuk & data tersinkron",
              tone: "success",
              durationMs: 3400,
            });
            if (active) router.replace("/home");
            return;
          }
        } catch {
          // Fall back to /auth so user sees any OAuth error feedback
        }
        if (active) router.replace("/auth");
        return;
      }
      if (isOnboarded) {
        router.replace("/home");
      } else {
        router.replace("/onboarding");
      }
    }, 1100);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOnboarded, router]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SimpanInMascot size={110} />
      <Text style={[styles.title, { color: theme.text }]}>SimpanIn</Text>
      <Text style={[styles.tagline, { color: theme.textMuted }]}>
        Simpan sekali. Temukan kapan saja.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: "900",
    marginTop: 18,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    fontWeight: "600",
    marginTop: 6,
  },
});
