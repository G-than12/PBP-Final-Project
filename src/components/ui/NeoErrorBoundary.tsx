import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ErrorBoundaryProps } from "expo-router";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import { SimpanInMascot } from "./SimpanInMascot";
import { NeoButton } from "./NeoButton";

/**
 * Global Expo Router ErrorBoundary styled in SimpanIn's Neobrutalist system.
 */
export function NeoErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: isDark ? "#4A4640" : "#000000",
          },
          NEO_SHADOW,
        ]}
      >
        <SimpanInMascot size={82} />
        <Text style={[styles.title, { color: theme.text }]}>
          Ada kendala tak terduga
        </Text>
        <Text style={[styles.message, { color: theme.textMuted }]}>
          Halaman ini mengalami gangguan saat dimuat. Kamu bisa mencoba memuat
          ulang tampilannya sekarang.
        </Text>
        {__DEV__ && error?.message ? (
          <View
            style={[
              styles.devErrorBox,
              {
                backgroundColor: isDark ? "#2E2B28" : "#F5F0E8",
                borderColor: isDark ? "#4A4640" : "#D9D2C5",
              },
            ]}
          >
            <Text style={[styles.devErrorText, { color: theme.textMuted }]}>
              {error.message}
            </Text>
          </View>
        ) : null}

        <NeoButton
          variant="yellow"
          size="lg"
          style={styles.retryBtn}
          onPress={() => void retry()}
        >
          Coba Lagi
        </NeoButton>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    borderWidth: 2,
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 4,
  },
  message: {
    fontSize: 13.5,
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 4,
  },
  devErrorBox: {
    width: "100%",
    borderWidth: 1.5,
    borderRadius: 10,
    padding: 10,
    marginBottom: 4,
  },
  devErrorText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  retryBtn: {
    width: "100%",
  },
});
