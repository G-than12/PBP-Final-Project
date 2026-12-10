import { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  LayoutChangeEvent,
  Platform,
  type KeyboardEvent,
} from "react-native";
import {
  KEYBOARD_ANIMATION_DURATION_MS,
  computeModalKeyboardFallbackPadding,
  computeResizeCompensationDelta,
} from "../../utils/keyboard";

interface UseSmoothKeyboardOptions {
  /** Whether keyboard tracking should be active (e.g. sheet is rendered). */
  enabled?: boolean;
  /** True while the parent sheet is running its exit animation. */
  isClosing?: boolean;
  /** Enables Modal-specific OS Dialog resize glide compensation on Android. */
  insideModal?: boolean;
  /** Optional extra bottom inset when an edge-to-edge screen spans under system nav bar. */
  edgeToEdgeBottomInset?: number;
  /** Animation duration in ms for fallback padding transitions on Android. */
  fallbackAnimationMs?: number;
  /** Animation duration in ms for gliding down after Dialog resize expansion. */
  resizeGlideMs?: number;
  /** Optional callback fired after keyboard finishes appearing (e.g. ScrollView scrollToEnd). */
  onKeyboardShowSettled?: (keyboardHeight: number) => void;
}

/**
 * Replaces React Native's jumpy `KeyboardAvoidingView` on Android & iOS with
 * smooth `Animated.timing` transitions:
 * - Prevents `0ms` post-keyboard `setState` teleports and `LayoutAnimation` blinks.
 * - Detects whether OS already shrank the container (`SOFT_INPUT_ADJUST_RESIZE`
 *   inside Android `<Modal>`) before applying fallback `paddingBottom`.
 * - Smoothly compensates upward `Dialog` expansion (`500 -> 800`) on keyboard
 *   dismiss via GPU-accelerated `translateY` (`useNativeDriver: true`).
 */
export function useSmoothKeyboard(options: UseSmoothKeyboardOptions = {}) {
  const {
    enabled = true,
    isClosing = false,
    insideModal = false,
    edgeToEdgeBottomInset = 0,
    fallbackAnimationMs = KEYBOARD_ANIMATION_DURATION_MS,
    resizeGlideMs = 230,
    onKeyboardShowSettled,
  } = options;

  const fallbackPaddingAnim = useRef(new Animated.Value(0)).current;
  const resizeGlideYAnim = useRef(new Animated.Value(0)).current;

  const layoutRef = useRef({ width: 0, height: 0, closedHeight: 0 });
  const keyboardHeightRef = useRef(0);
  const keyboardVisibleRef = useRef(false);
  const fallbackTargetRef = useRef(0);
  const isClosingRef = useRef(isClosing);
  isClosingRef.current = isClosing;

  const onShowSettledRef = useRef(onKeyboardShowSettled);
  onShowSettledRef.current = onKeyboardShowSettled;

  const frameTimerRef = useRef<number | null>(null);
  const showSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPendingMeasure = useCallback(() => {
    if (frameTimerRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(frameTimerRef.current);
      frameTimerRef.current = null;
    }
    if (showSettleTimerRef.current) {
      clearTimeout(showSettleTimerRef.current);
      showSettleTimerRef.current = null;
    }
  }, []);

  const animateFallbackPadding = useCallback(
    (toValue: number, duration: number) => {
      if (fallbackTargetRef.current === toValue) return;
      fallbackTargetRef.current = toValue;
      fallbackPaddingAnim.stopAnimation();
      Animated.timing(fallbackPaddingAnim, {
        toValue,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    },
    [fallbackPaddingAnim]
  );

  const getRawKeyboardTarget = useCallback(
    (rawHeight: number) => {
      if (rawHeight <= 0) return 0;
      return computeModalKeyboardFallbackPadding({
        closedHeight: layoutRef.current.closedHeight,
        currentHeight: layoutRef.current.height,
        keyboardHeight:
          Platform.OS === "android" && !insideModal
            ? rawHeight + edgeToEdgeBottomInset
            : rawHeight,
      });
    },
    [edgeToEdgeBottomInset, insideModal]
  );

  useEffect(() => {
    if (!enabled) {
      cancelPendingMeasure();
      layoutRef.current = { width: 0, height: 0, closedHeight: 0 };
      keyboardHeightRef.current = 0;
      keyboardVisibleRef.current = false;
      fallbackTargetRef.current = 0;
      fallbackPaddingAnim.stopAnimation();
      fallbackPaddingAnim.setValue(0);
      resizeGlideYAnim.stopAnimation();
      resizeGlideYAnim.setValue(0);
      return;
    }

    if (Platform.OS === "web") return;

    const showEventName =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEventName =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard?.addListener?.(
      showEventName,
      (event: KeyboardEvent) => {
        cancelPendingMeasure();
        const kbHeight = Math.max(0, event?.endCoordinates?.height ?? 0);
        keyboardHeightRef.current = kbHeight;
        keyboardVisibleRef.current = kbHeight > 0;
        const duration =
          Platform.OS === "ios" && event?.duration > 0
            ? event.duration
            : fallbackAnimationMs;

        const applyPadding = () => {
          const target = getRawKeyboardTarget(keyboardHeightRef.current);
          animateFallbackPadding(target, duration);
          if (onShowSettledRef.current && keyboardHeightRef.current > 0) {
            showSettleTimerRef.current = setTimeout(() => {
              showSettleTimerRef.current = null;
              onShowSettledRef.current?.(keyboardHeightRef.current);
            }, 60);
          }
        };

        // Inside an Android Modal, wait 2 frames for Dialog SOFT_INPUT_ADJUST_RESIZE
        // `onLayout` to commit so we don't briefly pulse fallback padding.
        if (
          insideModal &&
          Platform.OS === "android" &&
          typeof requestAnimationFrame === "function"
        ) {
          frameTimerRef.current = requestAnimationFrame(() => {
            frameTimerRef.current = requestAnimationFrame(() => {
              frameTimerRef.current = null;
              applyPadding();
            });
          });
        } else {
          applyPadding();
        }
      }
    );

    const hideSub = Keyboard?.addListener?.(
      hideEventName,
      (event: KeyboardEvent) => {
        cancelPendingMeasure();
        keyboardHeightRef.current = 0;
        keyboardVisibleRef.current = false;
        const duration =
          Platform.OS === "ios" && event?.duration > 0
            ? event.duration
            : fallbackAnimationMs;
        animateFallbackPadding(0, duration);
      }
    );

    return () => {
      cancelPendingMeasure();
      showSub?.remove?.();
      hideSub?.remove?.();
    };
  }, [
    enabled,
    insideModal,
    fallbackAnimationMs,
    cancelPendingMeasure,
    animateFallbackPadding,
    getRawKeyboardTarget,
    fallbackPaddingAnim,
    resizeGlideYAnim,
  ]);

  const onContainerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      const prev = layoutRef.current;

      // Reset cleanly on orientation/width changes without vertical glide distortion
      if (prev.width > 0 && Math.abs(width - prev.width) > 2) {
        layoutRef.current = { width, height, closedHeight: height };
        resizeGlideYAnim.stopAnimation();
        resizeGlideYAnim.setValue(0);
        return;
      }

      if (!keyboardVisibleRef.current && height > prev.closedHeight) {
        layoutRef.current.closedHeight = height;
      } else if (prev.closedHeight === 0) {
        layoutRef.current.closedHeight = height;
      }

      if (insideModal && Platform.OS === "android" && prev.height > 0) {
        const deltaY = computeResizeCompensationDelta({
          previousHeight: prev.height,
          nextHeight: height,
          closedHeight: layoutRef.current.closedHeight,
        });
        if (deltaY < 0) {
          resizeGlideYAnim.stopAnimation();
          resizeGlideYAnim.setValue(deltaY);
          Animated.timing(resizeGlideYAnim, {
            toValue: 0,
            duration: isClosingRef.current ? 200 : resizeGlideMs,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start();
        }
      }

      layoutRef.current.width = width;
      layoutRef.current.height = height;

      if (keyboardVisibleRef.current && keyboardHeightRef.current > 0) {
        const nextTarget = getRawKeyboardTarget(keyboardHeightRef.current);
        animateFallbackPadding(nextTarget, 160);
      }
    },
    [
      insideModal,
      resizeGlideMs,
      resizeGlideYAnim,
      getRawKeyboardTarget,
      animateFallbackPadding,
    ]
  );

  return {
    fallbackPaddingAnim,
    resizeGlideYAnim,
    onContainerLayout,
    keyboardVisibleRef,
  };
}
