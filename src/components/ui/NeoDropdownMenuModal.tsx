import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
  Animated,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Check } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import { useModalTransition } from "./useModalTransition";

export interface DropdownMenuOption<T extends string> {
  id: T;
  label: string;
  desc: string;
  icon: React.ReactElement<{ color?: string }>;
}

interface NeoDropdownMenuModalProps<T extends string> {
  visible: boolean;
  title: string;
  options: DropdownMenuOption<T>[];
  selectedValue: T;
  position: { top: number; right: number };
  onSelect: (value: T) => void;
  onClose: () => void;
}

/**
 * Anchored neobrutalist dropdown modal used for sorting and filtering lists.
 */
export function NeoDropdownMenuModal<T extends string>({
  visible,
  title,
  options,
  selectedValue,
  position,
  onSelect,
  onClose,
}: NeoDropdownMenuModalProps<T>) {
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const { isRendered, progress } = useModalTransition(visible, {
    enterType: "spring",
    tension: 100,
    friction: 10,
    exitDurationMs: 160,
  });

  if (!isRendered) return null;

  return (
    <Modal
      transparent
      visible={isRendered}
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View
        pointerEvents={visible ? "auto" : "none"}
        style={[styles.overlayWrap, { opacity: progress }]}
      >
        <Pressable style={styles.overlay} onPress={onClose} />

        <Animated.View
          style={[
            styles.card,
            {
              top: position.top,
              right: position.right,
              backgroundColor: theme.card,
              borderColor: isDark ? "#4A4640" : "#000000",
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-8, 0],
                  }),
                },
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.92, 1],
                  }),
                },
              ],
            },
          ]}
        >
        <View
          style={[
            styles.head,
            { borderBottomColor: isDark ? "#4A4640" : "#EAE6DE" },
          ]}
        >
          <Text style={[styles.headText, { color: theme.textMuted }]}>
            {title}
          </Text>
        </View>

        {options.map((opt, idx) => {
          const isSelected = selectedValue === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.75}
              style={[
                styles.row,
                isSelected &&
                  (isDark ? styles.rowSelectedDark : styles.rowSelected),
                idx < options.length - 1 && styles.rowBorder,
                { borderBottomColor: isDark ? "#4A4640" : "#F0ECE1" },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                onSelect(opt.id);
                onClose();
              }}
            >
              <View style={styles.rowLeft}>
                <View
                  style={[
                    styles.iconCircle,
                    isSelected
                      ? styles.iconCircleSelected
                      : {
                          backgroundColor: isDark ? "#33302A" : "#F5F0E8",
                          borderColor: isDark ? "#4A4640" : "#000000",
                        },
                  ]}
                >
                  {React.cloneElement(opt.icon, {
                    color: isSelected
                      ? "#000000"
                      : isDark
                      ? "#F7CB54"
                      : "#000000",
                  })}
                </View>
                <View>
                  <Text
                    style={[
                      styles.rowLabel,
                      {
                        color: isSelected
                          ? isDark
                            ? "#F7CB54"
                            : "#000000"
                          : theme.text,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <Text
                    style={[
                      styles.rowDesc,
                      {
                        color: isSelected
                          ? isDark
                            ? "#DDD6CA"
                            : "#5A544A"
                          : theme.textMuted,
                      },
                    ]}
                  >
                    {opt.desc}
                  </Text>
                </View>
              </View>

              {isSelected && (
                <View style={styles.checkPill}>
                  <Check size={12} color="#000000" strokeWidth={3} />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayWrap: {
    flex: 1,
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.25)",
  },
  card: {
    position: "absolute",
    width: 220,
    borderRadius: 12,
    borderWidth: 2,
    padding: 6,
    ...NEO_SHADOW_SM,
    zIndex: 9999,
  },
  head: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#EAE6DE",
    marginBottom: 4,
  },
  headText: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
  },
  rowSelected: {
    backgroundColor: "#FFF9E6",
  },
  rowSelectedDark: {
    backgroundColor: "#363022",
  },
  rowBorder: {
    borderBottomWidth: 1,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#000000",
    backgroundColor: "#F5F0E8",
    justifyContent: "center",
    alignItems: "center",
  },
  iconCircleSelected: {
    backgroundColor: "#F7CB54",
  },
  rowLabel: {
    fontSize: 12,
    fontWeight: "800",
  },
  rowDesc: {
    fontSize: 10,
    fontWeight: "500",
  },
  checkPill: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
});
