import React, { useRef } from "react";
import {
  View,
  Text,
  Modal,
  TouchableWithoutFeedback,
  StyleSheet,
  Animated,
} from "react-native";
import { NEO_SHADOW_LG, THEME_LIGHT, THEME_DARK } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import { NeoButton } from "./NeoButton";
import { useModalTransition } from "./useModalTransition";

interface NeoConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function NeoConfirmModal({
  visible,
  title,
  message,
  confirmText = "Konfirmasi",
  cancelText = "Batal",
  isDestructive = false,
  onConfirm,
  onCancel,
}: NeoConfirmModalProps) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const { isRendered, progress } = useModalTransition(visible, {
    enterType: "spring",
    tension: 88,
    friction: 8,
    exitDurationMs: 180,
  });

  // Preserve content during close animation if parent clears target immediately
  const cachedPropsRef = useRef({
    title,
    message,
    confirmText,
    cancelText,
    isDestructive,
  });
  if (visible) {
    cachedPropsRef.current = {
      title,
      message,
      confirmText,
      cancelText,
      isDestructive,
    };
  }
  const active = cachedPropsRef.current;

  if (!isRendered) return null;

  return (
    <Modal
      key={isDark ? "dark" : "light"}
      visible={isRendered}
      transparent
      animationType="none"
      onRequestClose={onCancel}
    >
      <Animated.View
        pointerEvents={visible ? "auto" : "none"}
        style={[styles.overlay, { opacity: progress }]}
      >
        {/* Backdrop touchable to close */}
        <TouchableWithoutFeedback onPress={onCancel}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.box,
            {
              backgroundColor: theme.surface,
              borderColor: isDark ? "#4A4640" : "#000000",
              transform: [
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.88, 1],
                  }),
                },
              ],
            },
            NEO_SHADOW_LG,
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]}>{active.title}</Text>
          <Text style={[styles.message, { color: theme.textMuted }]}>
            {active.message}
          </Text>

          <View style={styles.btnRow}>
            <NeoButton
              variant="secondary"
              onPress={onCancel}
              style={styles.btn}
            >
              {active.cancelText}
            </NeoButton>

            <NeoButton
              variant={active.isDestructive ? "danger" : "primary"}
              onPress={onConfirm}
              style={styles.btn}
            >
              {active.confirmText}
            </NeoButton>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  box: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 2.5,
    padding: 22,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 22,
  },
  btnRow: {
    flexDirection: "row",
    gap: 12,
  },
  btn: {
    flex: 1,
  },
});

