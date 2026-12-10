import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Check, RotateCcw } from "lucide-react-native";
import { NEO_SHADOW_LG } from "../../constants/theme";
import { NeoButton } from "../ui/NeoButton";
import {
  OnboardingHeader,
} from "./OnboardingChrome";

interface OnboardingDemoSuccessProps {
  step: number;
  isDark: boolean;
  successAnim: Animated.Value;
  onSkip: () => void;
  onNext: () => void;
  onReplay: () => void;
}

export function OnboardingDemoSuccess({
  step,
  isDark,
  successAnim,
  onSkip,
  onNext,
  onReplay,
}: OnboardingDemoSuccessProps) {
  const { width: windowWidth } = useWindowDimensions();
  const buttonWidth = Math.min(260, Math.max(200, windowWidth - 48));

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <OnboardingHeader
        step={step}
        darkSurface
        isDark={isDark}
        onBackPress={() => {
          Haptics.selectionAsync();
          onReplay();
        }}
        backAccessibilityLabel="Ulangi demo"
        onSkip={onSkip}
      />

      <Animated.View
        style={[
          styles.demoSuccessContainer,
          { opacity: successAnim },
        ]}
      >
        <Animated.View
          style={[
            styles.successCircle,
            {
              transform: [
                {
                  scale: successAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.55, 1],
                  }),
                },
                {
                  rotate: successAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["-14deg", "0deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <Check size={42} color="#000000" strokeWidth={3.5} />
        </Animated.View>
        <Text style={styles.demoSuccessTitle}>Tersimpan!</Text>
        <Text style={styles.demoSuccessSub}>Reel masuk ke koleksi "Resep"</Text>
        <NeoButton
          variant="yellow"
          size="lg"
          style={[styles.demoSuccessBtn, { width: buttonWidth }]}
          onPress={onNext}
        >
          Lanjutkan
        </NeoButton>
        <TouchableOpacity
          style={styles.replayDemoBtn}
          onPress={() => {
            Haptics.selectionAsync();
            onReplay();
          }}
        >
          <RotateCcw size={14} color="#C9C4BC" />
          <Text style={styles.replayDemoText}>Ulangi demo</Text>
        </TouchableOpacity>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#171717",
  },
  demoSuccessContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  successCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#A6E3D1",
    borderWidth: 3,
    borderColor: "#000000",
    ...NEO_SHADOW_LG,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  demoSuccessTitle: {
    fontSize: 34,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  demoSuccessSub: {
    fontSize: 15,
    color: "#C9C4BC",
    marginTop: 6,
    textAlign: "center",
  },
  demoSuccessBtn: {
    marginTop: 28,
    alignSelf: "center",
  },
  replayDemoBtn: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  replayDemoText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#C9C4BC",
  },
});
