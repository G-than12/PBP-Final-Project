import React, { useCallback, useEffect, useRef } from "react";
import { Animated, Platform, StyleProp, ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";

interface ScreenEntranceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: "slide_right" | "slide_up" | "fade";
  triggerKey?: string | number;
}

/**
 * Animasi masuk layar agar transisi rute tetap terasa mulus di Web
 * (di mana NativeStackView hanya mengganti display flex/none) maupun native.
 */
export function ScreenEntrance({
  children,
  style,
  variant = "slide_right",
  triggerKey,
}: ScreenEntranceProps) {
  const anim = useRef(new Animated.Value(0)).current;

  const playEntrance = useCallback(() => {
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      tension: 78,
      friction: 9,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [anim]);

  useFocusEffect(
    useCallback(() => {
      playEntrance();
    }, [playEntrance])
  );

  useEffect(() => {
    if (triggerKey !== undefined) {
      playEntrance();
    }
  }, [triggerKey, playEntrance]);

  const transform =
    variant === "fade"
      ? []
      : Platform.OS === "web"
      ? variant === "slide_up"
        ? [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [24, 0],
              }),
            },
          ]
        : [
            {
              translateX: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [32, 0],
              }),
            },
          ]
      : [
          {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [10, 0],
            }),
          },
        ];

  return (
    <Animated.View
      style={[
        { flex: 1, opacity: anim, transform },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}
