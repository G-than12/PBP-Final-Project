import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform } from "react-native";

interface ModalTransitionOptions {
  enterType?: "spring" | "timing";
  tension?: number;
  friction?: number;
  enterDurationMs?: number;
  exitDurationMs?: number;
}

/**
 * Keeps `<Modal>` mounted until its exit animation finishes so close/cancel/X
 * transitions are just as smooth as opening transitions.
 */
export function useModalTransition(
  visible: boolean,
  options: ModalTransitionOptions = {}
) {
  const {
    enterType = "spring",
    tension = 78,
    friction = 9,
    enterDurationMs = 190,
    exitDurationMs = 210,
  } = options;

  const [isRendered, setIsRendered] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const useNativeDriver = Platform.OS !== "web";

  useEffect(() => {
    if (visible && !isRendered) {
      progress.setValue(0);
      setIsRendered(true);
    }
  }, [visible, isRendered, progress]);

  useEffect(() => {
    if (!isRendered) return;

    progress.stopAnimation();
    if (visible) {
      if (enterType === "timing") {
        Animated.timing(progress, {
          toValue: 1,
          duration: enterDurationMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }).start();
      } else {
        Animated.spring(progress, {
          toValue: 1,
          tension,
          friction,
          useNativeDriver,
        }).start();
      }
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: exitDurationMs,
        easing: Easing.in(Easing.cubic),
        useNativeDriver,
      }).start(({ finished }) => {
        if (finished && !visibleRef.current) {
          setIsRendered(false);
        }
      });
    }
  }, [
    visible,
    isRendered,
    enterType,
    tension,
    friction,
    enterDurationMs,
    exitDurationMs,
    useNativeDriver,
    progress,
  ]);

  return { isRendered, progress };
}
