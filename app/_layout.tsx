import React, { useEffect } from "react";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { View, StyleSheet, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { useCloudSyncLifecycle } from "../src/services/cloudSyncCoordinator";
import { NeoToast } from "../src/components/ui/NeoToast";
import { NeoErrorBoundary } from "../src/components/ui/NeoErrorBoundary";

export { NeoErrorBoundary as ErrorBoundary };

export default function RootLayout() {
  useCloudSyncLifecycle();
  const router = useRouter();
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  useEffect(() => {
    if (Platform.OS === "web") return;

    const handleNotificationResponse = (
      response: Notifications.NotificationResponse | null | undefined
    ) => {
      const targetUrl = response?.notification?.request?.content?.data?.url;
      if (typeof targetUrl !== "string") return;
      if (
        /^\/link\/(?!temp_)[A-Za-z0-9_-]+$/.test(targetUrl) ||
        targetUrl === "/focus" ||
        targetUrl === "/calendar"
      ) {
        router.push(targetUrl as never);
      }
    };

    Notifications.getLastNotificationResponseAsync?.()
      .then((last) => {
        if (last) handleNotificationResponse(last);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response);
    });
    return () => {
      sub.remove();
    };
  }, [router]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const styleId = "simpanin-web-input-fix";
    if (document.getElementById(styleId)) return;
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      input::-ms-reveal,
      input::-ms-clear {
        display: none !important;
      }
      input:focus,
      textarea:focus {
        outline: none !important;
      }
      * {
        scrollbar-width: none !important;
        -ms-overflow-style: none !important;
      }
      *::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
    `;
    document.head.appendChild(style);
  }, []);

  return (
    <GestureHandlerRootView
      style={[
        styles.outerContainer,
        {
          backgroundColor:
            Platform.OS === "web"
              ? isDark
                ? "#121110"
                : "#EFEAE2"
              : theme.background,
        },
      ]}
    >
      <SafeAreaProvider>
        <StatusBar style={isDark ? "light" : "dark"} />
        <View style={[styles.appWrapper, { backgroundColor: theme.background }]}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.background },
              animation: "default",
              animationDuration: 280,
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" options={{ animation: "fade", animationDuration: 250 }} />
            <Stack.Screen name="auth" options={{ animation: "slide_from_bottom", animationDuration: 280 }} />
            <Stack.Screen name="home" options={{ animation: "fade", animationDuration: 220 }} />
            <Stack.Screen name="search" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="focus" options={{ animation: "slide_from_bottom", animationDuration: 300 }} />
            <Stack.Screen name="collection/[id]" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="link/[id]" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="calendar" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="settings/index" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="settings/cloud-sync" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="settings/backup" options={{ animation: "slide_from_right", animationDuration: 260 }} />
            <Stack.Screen name="settings/guide" options={{ animation: "slide_from_right", animationDuration: 260 }} />
          </Stack>
          <NeoToast />
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    overflow: "hidden",
  },
  appWrapper: {
    flex: 1,
    width: "100%",
    maxWidth: Platform.OS === "web" ? 540 : undefined,
    alignSelf: "center",
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.15,
          shadowRadius: 24,
        }
      : {}),
  },
});
