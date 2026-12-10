import type { RefObject } from "react";
import { Keyboard, Platform } from "react-native";

export const KEYBOARD_DISMISS_DEBOUNCE_MS = 140;
export const KEYBOARD_ANIMATION_DURATION_MS = 230;

interface BlurCapableInput {
  blur?: () => void;
}

/**
 * Computes extra fallback padding needed above the soft keyboard when a modal
 * or screen did not already shrink via OS window resizing (e.g. Android
 * edge-to-edge or iOS). Avoids duplicate padding when the OS already shrunk
 * the container to fit the keyboard.
 */
export function computeModalKeyboardFallbackPadding(params: {
  closedHeight: number;
  currentHeight: number;
  keyboardHeight: number;
}): number {
  const keyboardHeight = Math.max(0, params.keyboardHeight);
  if (keyboardHeight === 0) return 0;

  if (params.closedHeight <= 0 || params.currentHeight <= 0) {
    return keyboardHeight;
  }

  const osShrink = Math.max(0, params.closedHeight - params.currentHeight);
  const remainingOverlap = Math.max(0, keyboardHeight - osShrink);

  return remainingOverlap <= 12 ? 0 : remainingOverlap;
}

/**
 * Computes a negative Y compensation offset when an Android Dialog expands back
 * toward its resting height on keyboard dismissal, allowing `Animated.timing`
 * to glide the bottom sheet down smoothly instead of snapping in a single frame.
 */
export function computeResizeCompensationDelta(params: {
  previousHeight: number;
  nextHeight: number;
  closedHeight: number;
  minJumpThreshold?: number;
}): number {
  const {
    previousHeight,
    nextHeight,
    closedHeight,
    minJumpThreshold = 80,
  } = params;
  if (previousHeight <= 0 || nextHeight <= 0) return 0;

  const growth = nextHeight - previousHeight;
  if (growth < minJumpThreshold) return 0;

  const maxExpected =
    closedHeight > previousHeight
      ? Math.max(growth, closedHeight - previousHeight)
      : growth;
  return -Math.min(growth, maxExpected);
}

/**
 * Safely checks whether the soft keyboard is currently open.
 */
export function isKeyboardCurrentlyVisible(): boolean {
  if (Platform.OS === "web") return false;
  try {
    return Boolean(Keyboard?.isVisible?.());
  } catch {
    return false;
  }
}

/**
 * Dismisses any active soft keyboard without throwing in test/web environments.
 */
export function dismissKeyboardSafe(
  inputRef?: RefObject<BlurCapableInput | null>
): void {
  try {
    inputRef?.current?.blur?.();
  } catch {
    // Ignore blur errors if component is unmounting
  }
  if (Platform.OS === "web") return;
  try {
    Keyboard?.dismiss?.();
  } catch {
    // Ignore in environments where Keyboard mock omits dismiss
  }
}

/**
 * Coordinates hiding the soft keyboard *before* unmounting a focused
 * `TextInput` or navigating away, preventing Android's abrupt IME teardown
 * blink. When the keyboard is already hidden (or on web), executes immediately.
 */
export function runAfterKeyboardDismiss(
  action: () => void,
  options?: {
    delayMs?: number;
    inputRef?: RefObject<BlurCapableInput | null>;
  }
): ReturnType<typeof setTimeout> | null {
  const wasVisible = isKeyboardCurrentlyVisible();
  dismissKeyboardSafe(options?.inputRef);

  if (!wasVisible) {
    action();
    return null;
  }

  const delayMs = options?.delayMs ?? KEYBOARD_DISMISS_DEBOUNCE_MS;
  return setTimeout(() => {
    action();
  }, delayMs);
}
