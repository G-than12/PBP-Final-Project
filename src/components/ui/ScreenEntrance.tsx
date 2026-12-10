import React, { useCallback, useEffect, useRef } from "react";
import { Animated, Platform, StyleProp, View, ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";

interface ScreenEntranceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: "slide_right" | "slide_up" | "fade";
  triggerKey?: string | number;
}

/**
 * Animasi masuk layar untuk Web (di mana NativeStackView hanya mengganti display flex/none).
 * Di native, NativeStack sudah menjalankan animasi transisi hardware secara langsung agar tidak dobel/nyandet.
 */
export function ScreenEntrance({
  children,
  style,
  variant = "slide_right",
  triggerKey,
}: ScreenEntranceProps) {
  const isWeb = Platform.OS === "web";
  const anim = useRef(new Animated.Value(isWeb ? 0 : 1)).current;

  const playEntrance = useCallback(() => {
    if (!isWeb) return;
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      tension: 78,
      friction: 9,
      useNativeDriver: false,
    }).start();
  }, [anim, isWeb]);

  useFocusEffect(
    useCallback(() => {
      if (isWeb) {
        playEntrance();
      }
    }, [isWeb, playEntrance])
  );

  useEffect(() => {
    if (isWeb && triggerKey !== undefined) {
      playEntrance();
    }
  }, [isWeb, triggerKey, playEntrance]);

  if (!isWeb) {
    return <View style={[{ flex: 1 }, style]}>{children}</View>;
  }

  const transform =
    variant === "fade"
      ? []
      : variant === "slide_up"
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
