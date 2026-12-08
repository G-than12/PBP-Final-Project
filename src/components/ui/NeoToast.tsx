import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Check, Info, RotateCcw, Trash2, X } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import {
  NeoToastPayload,
  NeoToastTone,
  useToastStore,
} from "../../store/useToastStore";
import { useModalTransition } from "./useModalTransition";

function getToneAccent(tone: NeoToastTone): string {
  switch (tone) {
    case "danger":
      return "#FF8C79";
    case "warning":
      return "#F7CB54";
    case "info":
      return "#8FC9FF";
    default:
      return "#A6E3D1";
  }
}

function ToneIcon({ tone }: { tone: NeoToastTone }) {
  switch (tone) {
    case "danger":
      return <Trash2 size={15} color="#000000" strokeWidth={2.5} />;
    case "warning":
      return <RotateCcw size={15} color="#000000" strokeWidth={2.5} />;
    case "info":
      return <Info size={15} color="#000000" strokeWidth={2.5} />;
    default:
      return <Check size={15} color="#000000" strokeWidth={3} />;
  }
}

export function NeoToast() {
  const toast = useToastStore((state) => state.toast);
  const hideToast = useToastStore((state) => state.hideToast);
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const insets = useSafeAreaInsets();

  const cachedToastRef = useRef<NeoToastPayload | null>(null);
  if (toast) {
    cachedToastRef.current = toast;
  }

  const { isRendered, progress } = useModalTransition(Boolean(toast), {
    enterType: "spring",
    tension: 88,
    friction: 9,
    exitDurationMs: 180,
  });

  // Subtle bump animation when a new toast replaces an already visible toast
  const bumpAnim = useRef(new Animated.Value(0)).current;
  const lastIdRef = useRef<number | null>(null);
  const useNative = Platform.OS !== "web";

  useEffect(() => {
    if (!toast) return;
    if (lastIdRef.current !== null && lastIdRef.current !== toast.id) {
      bumpAnim.setValue(1);
      Animated.spring(bumpAnim, {
        toValue: 0,
        tension: 120,
        friction: 8,
        useNativeDriver: useNative,
      }).start();
    }
    lastIdRef.current = toast.id;

    const timer = setTimeout(() => {
      hideToast(toast.id);
    }, toast.durationMs ?? 3800);
    return () => clearTimeout(timer);
  }, [toast, hideToast, bumpAnim, useNative]);

  const activeToast = toast || cachedToastRef.current;
  if (!isRendered || !activeToast) return null;

  const tone: NeoToastTone = activeToast.tone || "success";
  const borderColor = isDark ? "#4A4640" : "#000000";
  const bottomOffset = Math.max(insets.bottom, 14) + 12;

  const handleActionPress = () => {
    const action = activeToast.onAction;
    const id = activeToast.id;
    Haptics.selectionAsync();
    hideToast(id);
    action?.();
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { bottom: bottomOffset }]}
    >
      <Animated.View
        pointerEvents={toast ? "auto" : "none"}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[
          styles.toastCard,
          {
            backgroundColor: theme.surface,
            borderColor,
            opacity: progress,
            transform: [
              {
                translateY: Animated.add(
                  progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [34, 0],
                  }),
                  bumpAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 8],
                  })
                ),
              },
              {
                scale: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.94, 1],
                }),
              },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.iconBadge,
            { backgroundColor: getToneAccent(tone), borderColor },
          ]}
        >
          <ToneIcon tone={tone} />
        </View>

        <Text
          style={[styles.messageText, { color: theme.text }]}
          numberOfLines={2}
        >
          {activeToast.message}
        </Text>

        {activeToast.actionLabel && activeToast.onAction ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleActionPress}
            style={[styles.actionBtn, { borderColor }]}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={activeToast.actionLabel}
          >
            <Text style={styles.actionText} maxFontSizeMultiplier={1.2}>
              {activeToast.actionLabel}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => hideToast(activeToast.id)}
            style={styles.closeBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Tutup notifikasi"
          >
            <X size={15} color={theme.textMuted} strokeWidth={2.5} />
          </TouchableOpacity>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 999,
    alignItems: "center",
  },
  toastCard: {
    width: "100%",
    maxWidth: 460,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 2,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 10,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  messageText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 17,
  },
  actionBtn: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  closeBtn: {
    padding: 4,
  },
});
