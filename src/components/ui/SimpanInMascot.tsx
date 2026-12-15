import React, { useEffect, useRef } from "react";
import { Animated, Easing, Image, Platform, StyleSheet } from "react-native";

const MASCOT_IMAGE = require("../../../assets/mascot.png");

interface SimpanInMascotProps {
  size?: number;
  small?: boolean;
  animated?: boolean;
}

export function SimpanInMascot({
  size,
  small = false,
  animated = !small,
}: SimpanInMascotProps) {
  const width = size || (small ? 36 : 96);
  const height = Math.round(width * 1.06);
  const floatAnim = useRef(new Animated.Value(0)).current;
  const useNative = Platform.OS !== "web";

  useEffect(() => {
    if (!animated) {
      floatAnim.stopAnimation();
      floatAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 1450,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1450,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ])
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [animated, floatAnim, useNative]);

  const animatedStyle = animated
    ? {
        transform: [
          {
            translateY: floatAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -5],
            }),
          },
          {
            rotate: floatAnim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: ["-1.2deg", "0deg", "1.2deg"],
            }),
          },
        ],
      }
    : undefined;

  return (
    <Animated.View style={[styles.container, { width, height }, animatedStyle]}>
      <Image
        source={MASCOT_IMAGE}
        style={{ width, height }}
        resizeMode="contain"
        accessibilityLabel="Logo SimpanIn"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: "center",
    alignItems: "center",
  },
});
