import React, { useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated } from "react-native";
import { useIsFocused } from "expo-router";
import * as Haptics from "expo-haptics";
import { X, FolderInput, Tag, CheckCheck, Trash2 } from "lucide-react-native";
import type { ThemePalette } from "../../constants/theme";
import { useToastStore } from "../../store/useToastStore";

interface CollectionBatchActionBarProps {
  visible: boolean;
  progress: Animated.Value;
  bottomInset: number;
  selectedCount: number;
  allDisplayedSelected: boolean;
  isDark: boolean;
  theme: ThemePalette;
  onToggleSelectAll: () => void;
  onExit: () => void;
  onOpenMove: () => void;
  onOpenTag: () => void;
  onMarkReviewed: () => void;
  onOpenDelete: () => void;
}

export function CollectionBatchActionBar({
  visible,
  progress,
  bottomInset,
  selectedCount,
  allDisplayedSelected,
  isDark,
  theme,
  onToggleSelectAll,
  onExit,
  onOpenMove,
  onOpenTag,
  onMarkReviewed,
  onOpenDelete,
}: CollectionBatchActionBarProps) {
  const isFocused = useIsFocused();
  const disabled = selectedCount === 0;

  useEffect(() => {
    if (!isFocused || !visible) return;
    return useToastStore.getState().registerBottomDock("batchBar");
  }, [isFocused, visible]);

  return (
    <Animated.View
      pointerEvents={visible ? "auto" : "none"}
      style={[
        styles.multiSelectBarWrap,
        {
          paddingBottom: Math.max(bottomInset + 14, 24),
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [120, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.multiSelectCard,
          {
            backgroundColor: theme.surface,
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        <View style={styles.multiSelectTopRow}>
          <Text style={[styles.multiSelectCountText, { color: theme.text }]}>
            {selectedCount} dipilih
          </Text>
          <View style={styles.multiSelectTopBtns}>
            <TouchableOpacity
              onPress={onToggleSelectAll}
              style={[
                styles.selectAllChip,
                {
                  backgroundColor: theme.cardSecondary,
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
              activeOpacity={0.8}
            >
              <Text style={[styles.selectAllChipText, { color: theme.text }]}>
                {allDisplayedSelected ? "Kosongkan" : "Pilih Semua"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onExit}
              style={[
                styles.exitSelectBtn,
                {
                  backgroundColor: theme.cardSecondary,
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
              accessibilityLabel="Keluar mode pilih"
            >
              <X size={15} color={theme.text} strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.multiSelectActionsRow}>
          <TouchableOpacity
            disabled={disabled}
            onPress={() => {
              Haptics.selectionAsync();
              onOpenMove();
            }}
            style={[
              styles.batchActionBtn,
              {
                backgroundColor: "#8FC9FF",
                opacity: disabled ? 0.45 : 1,
              },
            ]}
          >
            <FolderInput size={14} color="#000000" strokeWidth={2.5} />
            <Text style={styles.batchActionText}>Pindah</Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={disabled}
            onPress={() => {
              Haptics.selectionAsync();
              onOpenTag();
            }}
            style={[
              styles.batchActionBtn,
              {
                backgroundColor: "#D0B7FF",
                opacity: disabled ? 0.45 : 1,
              },
            ]}
          >
            <Tag size={14} color="#000000" strokeWidth={2.5} />
            <Text style={styles.batchActionText}>Tag</Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={disabled}
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onMarkReviewed();
            }}
            style={[
              styles.batchActionBtn,
              {
                backgroundColor: "#A6E3D1",
                opacity: disabled ? 0.45 : 1,
              },
            ]}
          >
            <CheckCheck size={14} color="#000000" strokeWidth={2.5} />
            <Text style={styles.batchActionText}>Tinjau</Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={disabled}
            onPress={() => {
              Haptics.selectionAsync();
              onOpenDelete();
            }}
            style={[
              styles.batchActionBtn,
              {
                backgroundColor: "#FF8C79",
                opacity: disabled ? 0.45 : 1,
              },
            ]}
          >
            <Trash2 size={14} color="#000000" strokeWidth={2.5} />
            <Text style={styles.batchActionText}>Hapus</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  multiSelectBarWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 0,
    zIndex: 98,
    alignItems: "center",
  },
  multiSelectCard: {
    width: "100%",
    maxWidth: 480,
    borderWidth: 2,
    borderRadius: 16,
    padding: 12,
    gap: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  multiSelectTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  multiSelectCountText: {
    fontSize: 14,
    fontWeight: "900",
  },
  multiSelectTopBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectAllChip: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selectAllChipText: {
    fontSize: 11,
    fontWeight: "800",
  },
  exitSelectBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  multiSelectActionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  batchActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  batchActionText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
});
