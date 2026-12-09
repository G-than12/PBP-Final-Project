import React, { useEffect } from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { getConfiguredSupabaseUrl } from "../src/lib/supabase";
import {
  completeOAuthSessionFromUrl,
  getCurrentSupabaseUser,
} from "../src/services/supabaseSync";
import { showNeoToast } from "../src/store/useToastStore";
import {
  hasOAuthCallbackUrl,
  isPasswordRecoveryPending,
  runFullCloudSync,
} from "../src/services/cloudSyncCoordinator";

interface PersistHandle {
  hasHydrated?: () => boolean;
  onFinishHydration?: (cb: () => void) => (() => void) | undefined;
}

async function waitForStoreHydrationWithTimeout(timeoutMs = 1500): Promise<void> {
  const persistApi = (
    useSimpanInStore as typeof useSimpanInStore & { persist?: PersistHandle }
  ).persist;
  if (!persistApi || typeof persistApi.hasHydrated !== "function") return;
  if (persistApi.hasHydrated()) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub?.();
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    const unsub = persistApi.onFinishHydration?.(finish);
  });
}

export default function SplashScreen() {
  const router = useRouter();
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  useEffect(() => {
    let active = true;

    const boot = async () => {
      await Promise.all([
        new Promise<void>((resolve) => setTimeout(resolve, 1100)),
        waitForStoreHydrationWithTimeout(),
      ]);
      if (!active) return;

      if (isPasswordRecoveryPending()) {
        router.replace("/auth?recovery=1");
        return;
      }

      if (hasOAuthCallbackUrl()) {
        try {
          const callbackUrl =
            Platform.OS === "web" && typeof window !== "undefined"
              ? window.location.href
              : "";
          if (Platform.OS === "web" && typeof window !== "undefined") {
            window.history.replaceState(null, "", window.location.pathname);
          }
          const user =
            (callbackUrl
              ? await completeOAuthSessionFromUrl(callbackUrl)
              : null) || (await getCurrentSupabaseUser());
          if (!active) return;

          if (user) {
            const store = useSimpanInStore.getState();
            if (!store.isOnboarded) store.setOnboarded(true);
            store.prepareWorkspaceForAuthenticatedUser(
              user.id,
              getConfiguredSupabaseUrl()
            );
            store.setCloudSync(true);
            await runFullCloudSync({ enableCloudSync: true });
            if (!active) return;

            showNeoToast({
              message: user.email
                ? `Berhasil masuk (${user.email})`
                : "Berhasil masuk & data tersinkron",
              tone: "success",
              durationMs: 3400,
            });
            router.replace("/home");
            return;
          }
        } catch {
          // Fall back to /auth so user sees any OAuth error feedback
        }
        if (active) router.replace("/auth");
        return;
      }

      if (useSimpanInStore.getState().isOnboarded) {
        router.replace("/home");
      } else {
        router.replace("/onboarding");
      }
    };

    void boot();
    return () => {
      active = false;
    };
  }, [router]);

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
    fontSize: 13,
    fontWeight: "700",
    marginTop: 6,
  },
});
