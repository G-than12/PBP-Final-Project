import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated } from "react-native";

export type OnboardingSlideAnimatedStyle = React.ComponentProps<typeof Animated.View>["style"];
import { ChevronLeft } from "lucide-react-native";
import { NEO_SHADOW_SM, THEME_LIGHT, THEME_DARK } from "../../constants/theme";

interface OnboardingHeaderProps {
  step: number;
  totalSteps?: number;
  darkSurface?: boolean;
  showBack?: boolean;
  onBackPress: () => void;
  backAccessibilityLabel?: string;
  showSkip?: boolean;
  onSkip: () => void;
  isDark: boolean;
}

export function OnboardingHeader({
  step,
  totalSteps = 8,
  darkSurface = false,
  showBack = true,
  onBackPress,
  backAccessibilityLabel,
  showSkip = true,
  onSkip,
  isDark,
}: OnboardingHeaderProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const iconColor = darkSurface ? "#FFFFFF" : theme.text;
  const badgeBg = darkSurface ? "#2A2724" : isDark ? "#2A2724" : "#FFFFFF";
  const badgeBorder = darkSurface ? "#4A4640" : isDark ? "#4A4640" : "#000000";
  const skipColor = darkSurface ? "#C9C4BC" : theme.textMuted;

  return (
    <View style={styles.onboardTop}>
      {showBack ? (
        <TouchableOpacity
          onPress={onBackPress}
          style={styles.plainBtn}
          accessibilityLabel={backAccessibilityLabel}
        >
          <ChevronLeft size={24} color={iconColor} />
        </TouchableOpacity>
      ) : (
        <View style={styles.plainBtn} />
      )}
      <View
        style={[
          styles.stepBadge,
          { backgroundColor: badgeBg, borderColor: badgeBorder },
        ]}
      >
        <Text style={[styles.stepBadgeText, { color: iconColor }]}>
          {step + 1} / {totalSteps}
        </Text>
      </View>
      {showSkip ? (
        <TouchableOpacity onPress={onSkip}>
          <Text style={[styles.textBtn, { color: skipColor }]}>Lewati</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.plainBtn} />
      )}
    </View>
  );
}

interface OnboardingPaginationDotsProps {
  currentStep: number;
  totalSteps?: number;
  onSelectStep: (step: number) => void;
  isDark: boolean;
}

export function OnboardingPaginationDots({
  currentStep,
  totalSteps = 8,
  onSelectStep,
  isDark,
}: OnboardingPaginationDotsProps) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: totalSteps }, (_, i) => (
        <TouchableOpacity
          key={i}
          onPress={() => onSelectStep(i)}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          accessibilityLabel={`Langkah ${i + 1}`}
        >
          <View
            style={[
              styles.dotItem,
              { backgroundColor: isDark ? "#4A4640" : "#C9C4BC" },
              i === currentStep && [
                styles.dotItemActive,
                { backgroundColor: isDark ? "#F7CB54" : "#111111" },
              ],
            ]}
          />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  onboardTop: {
    height: 52,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  plainBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
  },
  stepBadge: {
    borderWidth: 2,
    borderColor: "#000000",
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: "#FFFFFF",
    ...NEO_SHADOW_SM,
    borderRadius: 999,
  },
  stepBadgeText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  textBtn: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#666158",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  dotItem: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#C9C4BC",
  },
  dotItemActive: {
    width: 22,
    backgroundColor: "#111111",
  },
});
