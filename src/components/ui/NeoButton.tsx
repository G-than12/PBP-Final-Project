import React, { useState, useRef } from "react";
import {
  Text,
  Pressable,
  Animated,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
} from "react-native";
import * as Haptics from "expo-haptics";
import { NEO_SHADOW_SM, THEME_LIGHT, THEME_DARK } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";

const OUTER_LAYOUT_KEYS = new Set<keyof ViewStyle>([
  "flex",
  "flexGrow",
  "flexShrink",
  "flexBasis",
  "width",
  "minWidth",
  "maxWidth",
  "margin",
  "marginTop",
  "marginBottom",
  "marginLeft",
  "marginRight",
  "marginHorizontal",
  "marginVertical",
  "marginStart",
  "marginEnd",
  "alignSelf",
  "position",
  "top",
  "bottom",
  "left",
  "right",
  "zIndex",
]);

function flattenViewStyle(
  input: StyleProp<ViewStyle>,
  target: Record<string, unknown>
): void {
  if (!input || typeof input === "boolean") return;
  if (Array.isArray(input)) {
    for (const item of input) {
      flattenViewStyle(item as StyleProp<ViewStyle>, target);
    }
    return;
  }
  if (typeof input === "object") {
    Object.assign(target, input);
  }
}

function splitButtonStyle(style: StyleProp<ViewStyle>): {
  outerStyle: ViewStyle;
  innerStyle: ViewStyle;
} {
  const flat: Record<string, unknown> = {};
  flattenViewStyle(style, flat);
  const outerStyle: Record<string, unknown> = {};
  const innerStyle: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(flat)) {
    if (OUTER_LAYOUT_KEYS.has(key as keyof ViewStyle)) {
      outerStyle[key] = value;
    } else {
      innerStyle[key] = value;
    }
  }

  return {
    outerStyle: outerStyle as ViewStyle,
    innerStyle: innerStyle as ViewStyle,
  };
}

interface NeoButtonProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: "primary" | "yellow" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: React.ReactNode;
}

export function NeoButton({
  children,
  onPress,
  variant = "primary",
  size = "md",
  disabled = false,
  style,
  textStyle,
  icon,
}: NeoButtonProps) {
  const [isPressed, setIsPressed] = useState(false);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const handlePressIn = () => {
    setIsPressed(true);
    Animated.spring(scaleAnim, {
      toValue: 0.95,
      useNativeDriver: true,
      tension: 120,
      friction: 6,
    }).start();
  };

  const handlePressOut = () => {
    setIsPressed(false);
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 80,
      friction: 6,
    }).start();
  };

  const handlePress = () => {
    if (disabled) return;
    Haptics.selectionAsync();
    onPress?.();
  };

  const getBackgroundColor = () => {
    if (disabled) return isDark ? "#2C2926" : "#E8E2D5";
    switch (variant) {
      case "yellow":
        return "#F7CB54";
      case "primary":
        return isDark ? "#FFFFFF" : "#000000";
      case "secondary":
        return isDark ? "#2E2B28" : "#F5F0E8";
      case "danger":
        return "#EF4444";
      case "ghost":
        return "transparent";
      default:
        return isDark ? "#FFFFFF" : "#000000";
    }
  };

  const getTextColor = () => {
    if (disabled) return isDark ? "#8A8478" : "#6E685E";
    switch (variant) {
      case "yellow":
        return "#000000";
      case "primary":
        return isDark ? "#000000" : "#FFFFFF";
      case "secondary":
        return theme.text;
      case "danger":
        return "#FFFFFF";
      case "ghost":
        return theme.text;
      default:
        return "#FFFFFF";
    }
  };

  const { outerStyle, innerStyle } = splitButtonStyle(style);

  return (
    <Animated.View style={[outerStyle, { transform: [{ scale: scaleAnim }] }]}>
      <Pressable
        disabled={disabled}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.button,
          styles[size],
          {
            backgroundColor: getBackgroundColor(),
            borderColor: isDark ? (variant === "ghost" ? "transparent" : "#4A4640") : (variant === "ghost" ? "transparent" : "#000000"),
          },
          variant !== "ghost" && !disabled && (isPressed ? styles.pressedOffset : NEO_SHADOW_SM),
          innerStyle,
        ]}
      >
        {icon}
        {React.isValidElement(children) ? (
          children
        ) : (
          <Text
            style={[
              styles.text,
              styles[`text_${size}`],
              { color: getTextColor() },
              textStyle,
            ]}
          >
            {children}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    gap: 8,
  },
  pressedOffset: {
    transform: [{ translateX: 2 }, { translateY: 2 }],
  },
  sm: {
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  md: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  lg: {
    paddingVertical: 15,
    paddingHorizontal: 22,
  },
  text: {
    fontWeight: "800",
    textAlign: "center",
    flexShrink: 1,
  },
  text_sm: {
    fontSize: 12,
  },
  text_md: {
    fontSize: 14,
  },
  text_lg: {
    fontSize: 16,
  },
});

