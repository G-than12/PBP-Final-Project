import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  PanResponder,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { X } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import { useModalTransition } from "./useModalTransition";

interface NeoBottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function NeoBottomSheet({
  visible,
  title,
  onClose,
  children,
}: NeoBottomSheetProps) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const insets = useSafeAreaInsets();
  const { isRendered, progress } = useModalTransition(visible, {
    enterType: "spring",
    tension: 76,
    friction: 9,
    exitDurationMs: 220,
  });

  const dragY = useRef(new Animated.Value(0)).current;
  const visibleRef = useRef(visible);
  const onCloseRef = useRef(onClose);
  visibleRef.current = visible;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      dragY.stopAnimation();
      dragY.setValue(0);
    }
  }, [visible, dragY]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        visibleRef.current &&
        Math.abs(gesture.dy) > 6 &&
        Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_, gesture) => {
        const clamped = gesture.dy >= 0 ? gesture.dy : gesture.dy * 0.16;
        dragY.setValue(clamped);
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 85 || gesture.vy > 0.6) {
          Haptics.selectionAsync();
          onCloseRef.current();
          return;
        }
        Animated.spring(dragY, {
          toValue: 0,
          tension: 115,
          friction: 11,
          overshootClamping: true,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, {
          toValue: 0,
          tension: 115,
          friction: 11,
          overshootClamping: true,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      },
    })
  ).current;

  if (!isRendered) return null;

  const safeBottomPadding = Math.max(insets.bottom, 16) + 8;
  const backdropOpacity = Animated.multiply(
    progress,
    dragY.interpolate({
      inputRange: [0, 260],
      outputRange: [1, 0.25],
      extrapolate: "clamp",
    })
  );

  return (
    <Modal
      key={isDark ? "dark" : "light"}
      visible={isRendered}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View
        pointerEvents={visible ? "auto" : "none"}
        style={[
          styles.overlay,
          {
            opacity: backdropOpacity,
          },
        ]}
      >
        {/* Backdrop overlay */}
        <TouchableWithoutFeedback
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={`Tutup ${title}`}
        >
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.keyboardWrap}
        >
          <Animated.View
            style={[
              styles.sheetContainer,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
                paddingBottom: safeBottomPadding,
                opacity: progress.interpolate({
                  inputRange: [0, 0.2, 1],
                  outputRange: [0, 1, 1],
                }),
                transform: [
                  {
                    translateY: Animated.add(
                      progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [240, 0],
                      }),
                      dragY
                    ),
                  },
                  {
                    scale: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            {/* Swipe-down handle & header */}
            <View {...panResponder.panHandlers}>
              <View
                style={[
                  styles.grabBar,
                  { backgroundColor: isDark ? "#4A4640" : "#D6CFC4" },
                ]}
              />

              <View style={styles.header}>
                <Text
                  style={[styles.title, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                <TouchableOpacity
                  onPress={onClose}
                  style={[
                    styles.closeBtn,
                    {
                      backgroundColor: theme.cardSecondary,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup panel"
                >
                  <X size={18} color={theme.text} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.content}>{children}</View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  keyboardWrap: {
    width: "100%",
    maxWidth: Platform.OS === "web" ? 540 : undefined,
    alignItems: "center",
  },
  sheetContainer: {
    width: "100%",
    maxWidth: Platform.OS === "web" ? 540 : undefined,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
    borderRightWidth: 2.5,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: Platform.OS === "web" ? "88vh" : "92%",
    minHeight: 180,
  },
  grabBar: {
    width: 44,
    height: 5,
    borderRadius: 3,
    alignSelf: "center",
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    flex: 1,
    paddingRight: 10,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    flex: 1,
    minHeight: 0,
    width: "100%",
  },
});
