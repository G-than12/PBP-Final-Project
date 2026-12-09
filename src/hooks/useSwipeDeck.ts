import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  useWindowDimensions,
} from "react-native";

export type SwipeDeckAction = "next" | "prev" | "snap";

export function resolveSwipeDeckGesture(params: {
  dx: number;
  vx: number;
  currentIndex: number;
  swipeThreshold?: number;
  velocityThreshold?: number;
}): SwipeDeckAction {
  const swipeThreshold = params.swipeThreshold ?? 85;
  const velocityThreshold = params.velocityThreshold ?? 0.55;

  if (params.dx < -swipeThreshold || params.vx < -velocityThreshold) {
    return "next";
  }
  if (
    params.currentIndex > 0 &&
    (params.dx > swipeThreshold || params.vx > velocityThreshold)
  ) {
    return "prev";
  }
  return "snap";
}

export interface UseSwipeDeckOptions<T> {
  items: readonly T[];
  onAdvanceItem?: (item: T, index: number) => void;
  resetKey?: string;
  swipeThreshold?: number;
  velocityThreshold?: number;
}

/**
 * Manages swipeable stacked card deck gestures, offscreen spring/timing transitions,
 * and next/prev card peek interpolations.
 */
export function useSwipeDeck<T>({
  items,
  onAdvanceItem,
  resetKey,
  swipeThreshold = 85,
  velocityThreshold = 0.55,
}: UseSwipeDeckOptions<T>) {
  const { width: windowWidth } = useWindowDimensions();
  const offscreenX = Math.max(420, Math.round(windowWidth * 1.1));
  const useNative = Platform.OS !== "web";

  const [currentIndex, setCurrentIndex] = useState(0);

  const panX = useRef(new Animated.Value(0)).current;
  const backRevealAnim = useRef(new Animated.Value(1)).current;
  const isAnimatingRef = useRef(false);
  const transitionDirRef = useRef<"init" | "next" | "prev">("init");
  const offscreenXRef = useRef(offscreenX);
  const currentIndexRef = useRef(0);
  const currentItemRef = useRef<T | undefined>(undefined);
  const onAdvanceItemRef = useRef(onAdvanceItem);
  const swipeThresholdRef = useRef(swipeThreshold);
  const velocityThresholdRef = useRef(velocityThreshold);
  const prevResetKeyRef = useRef(resetKey);

  offscreenXRef.current = offscreenX;
  currentIndexRef.current = currentIndex;
  currentItemRef.current = items[currentIndex];
  onAdvanceItemRef.current = onAdvanceItem;
  swipeThresholdRef.current = swipeThreshold;
  velocityThresholdRef.current = velocityThreshold;

  const resetDeck = useCallback(() => {
    panX.stopAnimation();
    backRevealAnim.stopAnimation();
    panX.setValue(0);
    backRevealAnim.setValue(1);
    isAnimatingRef.current = false;
    transitionDirRef.current = "init";
    setCurrentIndex(0);
  }, [panX, backRevealAnim]);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      resetDeck();
    }
  }, [resetKey, resetDeck]);

  useLayoutEffect(() => {
    panX.stopAnimation();
    backRevealAnim.stopAnimation();
    panX.setValue(0);
    isAnimatingRef.current = false;

    if (
      transitionDirRef.current === "next" ||
      transitionDirRef.current === "prev"
    ) {
      backRevealAnim.setValue(0);
      Animated.timing(backRevealAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }).start();
    } else {
      backRevealAnim.setValue(1);
    }
  }, [currentIndex, panX, backRevealAnim, useNative]);

  useEffect(() => {
    transitionDirRef.current = "init";
  }, [currentIndex]);

  const triggerNext = useCallback(
    (direction: -1 | 1 = -1, fromSwipe = false) => {
      const activeItem = currentItemRef.current;
      if (isAnimatingRef.current || !activeItem) return;
      isAnimatingRef.current = true;
      onAdvanceItemRef.current?.(activeItem, currentIndexRef.current);

      Animated.timing(panX, {
        toValue: direction * offscreenXRef.current,
        duration: fromSwipe ? 160 : 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start(({ finished }) => {
        if (!finished) {
          isAnimatingRef.current = false;
          return;
        }
        transitionDirRef.current = "next";
        setCurrentIndex((i) => i + 1);
      });
    },
    [panX]
  );

  const triggerPrev = useCallback(
    (fromSwipe = false) => {
      if (isAnimatingRef.current || currentIndexRef.current <= 0) return;
      isAnimatingRef.current = true;

      Animated.timing(panX, {
        toValue: offscreenXRef.current,
        duration: fromSwipe ? 160 : 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start(({ finished }) => {
        if (!finished) {
          isAnimatingRef.current = false;
          return;
        }
        transitionDirRef.current = "prev";
        setCurrentIndex((i) => Math.max(0, i - 1));
      });
    },
    [panX]
  );

  const triggerNextRef = useRef(triggerNext);
  const triggerPrevRef = useRef(triggerPrev);
  triggerNextRef.current = triggerNext;
  triggerPrevRef.current = triggerPrev;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        !isAnimatingRef.current &&
        Math.abs(gesture.dx) > 8 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        if (currentIndexRef.current === 0 && gesture.dx > 0) {
          // First card has no previous card: apply gentle rubber-band resistance
          panX.setValue(gesture.dx * 0.22);
          return;
        }
        panX.setValue(gesture.dx);
      },
      onPanResponderRelease: (_, gesture) => {
        const action = resolveSwipeDeckGesture({
          dx: gesture.dx,
          vx: gesture.vx,
          currentIndex: currentIndexRef.current,
          swipeThreshold: swipeThresholdRef.current,
          velocityThreshold: velocityThresholdRef.current,
        });
        if (action === "next") {
          triggerNextRef.current(-1, true);
        } else if (action === "prev") {
          triggerPrevRef.current(true);
        } else {
          Animated.spring(panX, {
            toValue: 0,
            tension: 120,
            friction: 14,
            overshootClamping: true,
            useNativeDriver: Platform.OS !== "web",
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(panX, {
          toValue: 0,
          tension: 120,
          friction: 14,
          overshootClamping: true,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      },
    })
  ).current;

  const nextPeekProgress = useRef(
    panX.interpolate({
      inputRange: [-240, 0, 240],
      outputRange: [1, 0, 0],
      extrapolate: "clamp",
    })
  ).current;

  const prevPeekProgress = useRef(
    panX.interpolate({
      inputRange: [-240, 0, 240],
      outputRange: [0, 0, 1],
      extrapolate: "clamp",
    })
  ).current;

  const currentItem = items[currentIndex];
  const prevItem = currentIndex > 0 ? items[currentIndex - 1] : null;
  const nextItem =
    currentIndex < items.length - 1 ? items[currentIndex + 1] : null;
  const isCompleted = items.length > 0 && currentIndex >= items.length;

  return {
    currentIndex,
    currentItem,
    prevItem,
    nextItem,
    isCompleted,
    panX,
    backRevealAnim,
    nextPeekProgress,
    prevPeekProgress,
    panHandlers: panResponder.panHandlers,
    isAnimatingRef,
    triggerNext,
    triggerPrev,
    resetDeck,
  };
}
