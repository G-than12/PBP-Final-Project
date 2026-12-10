import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { ChevronLeft } from "lucide-react-native";
import { NEO_SHADOW_SM, THEME_DARK, THEME_LIGHT } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";

export interface NeoHeaderIconButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  withHaptics?: boolean;
}

export const NeoHeaderIconButton = React.memo(function NeoHeaderIconButton({
  onPress,
  accessibilityLabel,
  children,
  style,
  withHaptics = true,
}: NeoHeaderIconButtonProps) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[
        styles.iconBtn,
        {
          backgroundColor: theme.surface,
          borderColor: isDark ? "#4A4640" : "#000000",
        },
        style,
      ]}
      onPress={() => {
        if (withHaptics) {
          Haptics.selectionAsync();
        }
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </TouchableOpacity>
  );
});

export interface NeoHeaderProps {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  backAccessibilityLabel?: string;
  leftSlot?: React.ReactNode;
  centerSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  alignTitle?: "center" | "left";
  bordered?: boolean;
  gap?: number;
  containerStyle?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
  subtitleStyle?: StyleProp<TextStyle>;
}

/**
 * Shared 68px Neobrutalist top navigation header used across primary and settings screens.
 */
export const NeoHeader = React.memo(function NeoHeader({
  title,
  subtitle,
  onBack,
  backAccessibilityLabel = "Kembali",
  leftSlot,
  centerSlot,
  rightSlot,
  alignTitle,
  bordered = true,
  gap,
  containerStyle,
  titleStyle,
  subtitleStyle,
}: NeoHeaderProps) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const resolvedAlign = alignTitle ?? (subtitle ? "left" : "center");

  const resolvedLeft =
    leftSlot !== undefined
      ? leftSlot
      : onBack
      ? (
        <NeoHeaderIconButton
          onPress={onBack}
          accessibilityLabel={backAccessibilityLabel}
        >
          <ChevronLeft size={22} color={theme.text} />
        </NeoHeaderIconButton>
      )
      : null;

  const resolvedCenter =
    centerSlot !== undefined ? (
      centerSlot
    ) : title !== undefined ? (
      resolvedAlign === "left" ? (
        <View
          style={[
            styles.leftTitleCol,
            gap !== undefined && styles.leftTitleColNoMargin,
          ]}
        >
          <Text
            style={[styles.leftTitle, { color: theme.text }, titleStyle]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, { color: theme.textMuted }, subtitleStyle]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text
          style={[styles.centerTitle, { color: theme.text }, titleStyle]}
          numberOfLines={1}
        >
          {title}
        </Text>
      )
    ) : null;

  const resolvedRight =
    rightSlot !== undefined ? (
      rightSlot
    ) : resolvedLeft && resolvedAlign === "center" ? (
      <View style={styles.rightSpacer} />
    ) : null;

  return (
    <View
      style={[
        styles.header,
        bordered
          ? { borderBottomWidth: 2, borderBottomColor: theme.border }
          : null,
        gap !== undefined ? { gap } : null,
        containerStyle,
      ]}
    >
      {resolvedLeft}
      {resolvedCenter}
      {resolvedRight}
    </View>
  );
});

const styles = StyleSheet.create({
  header: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 8,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    ...NEO_SHADOW_SM,
  },
  centerTitle: {
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.3,
    textAlign: "center",
    flexShrink: 1,
    marginHorizontal: 8,
  },
  leftTitleCol: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: 8,
  },
  leftTitleColNoMargin: {
    marginHorizontal: 0,
  },
  leftTitle: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 1,
  },
  rightSpacer: {
    width: 42,
    height: 42,
  },
});
