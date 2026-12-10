import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Check,
  MessageSquare,
  Copy,
  MoreHorizontal,
  Folder,
  ArrowDown,
  ArrowLeft,
} from "lucide-react-native";
import { ThemePalette } from "../../constants/theme";
import { SimpanInMascot } from "../ui/SimpanInMascot";
import { NeoButton } from "../ui/NeoButton";
import { PlatformLogo } from "../ui/PlatformLogo";

interface OnboardingDemoShareSheetProps {
  isDark: boolean;
  theme: ThemePalette;
  shareSheetAnim: Animated.Value;
  hintFloatStyle: {
    transform: { translateY: Animated.AnimatedInterpolation<string | number> }[];
  };
  onPickSimpanIn: () => void;
}

export function OnboardingDemoShareSheet({
  isDark,
  theme,
  shareSheetAnim,
  hintFloatStyle,
  onPickSimpanIn,
}: OnboardingDemoShareSheetProps) {
  const insets = useSafeAreaInsets();
  const safeBottomPadding = Math.max(insets.bottom, 16) + 20;

  return (
    <Animated.View
      style={[
        styles.fakeSheet,
        {
          backgroundColor: isDark ? "#242220" : "#FFFFFF",
          borderColor: isDark ? "#4A4640" : "#000000",
          paddingBottom: safeBottomPadding,
          opacity: shareSheetAnim,
          transform: [
            {
              translateY: shareSheetAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [220, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.sheetHandleBar} />
      <Text style={[styles.fakeSheetTitle, { color: theme.text }]}>
        Bagikan tautan
      </Text>
      <View style={styles.shareGrid}>
        <View style={styles.shareCol}>
          <View
            style={[
              styles.shareIconCircle,
              {
                backgroundColor: isDark ? "#33302C" : "#EEEAE4",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <MessageSquare size={20} color={theme.textMuted} />
          </View>
          <Text style={[styles.shareColText, { color: theme.textSecondary }]}>
            Pesan
          </Text>
        </View>

        <TouchableOpacity
          style={styles.highlightAppBtn}
          activeOpacity={0.85}
          onPress={onPickSimpanIn}
        >
          <Animated.View style={[styles.highlightTooltip, hintFloatStyle]}>
            <ArrowDown size={11} color="#000000" strokeWidth={3} />
            <Text style={styles.highlightTooltipText}>Ketuk SimpanIn</Text>
          </Animated.View>
          <SimpanInMascot small size={34} />
          <Text style={styles.highlightAppName}>SimpanIn</Text>
        </TouchableOpacity>

        <View style={styles.shareCol}>
          <View
            style={[
              styles.shareIconCircle,
              {
                backgroundColor: isDark ? "#33302C" : "#EEEAE4",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <Copy size={20} color={theme.textMuted} />
          </View>
          <Text style={[styles.shareColText, { color: theme.textSecondary }]}>
            Salin link
          </Text>
        </View>

        <View style={styles.shareCol}>
          <View
            style={[
              styles.shareIconCircle,
              {
                backgroundColor: isDark ? "#33302C" : "#EEEAE4",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <MoreHorizontal size={20} color={theme.textMuted} />
          </View>
          <Text style={[styles.shareColText, { color: theme.textSecondary }]}>
            Lainnya
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

interface OnboardingDemoSaveSheetProps {
  isDark: boolean;
  theme: ThemePalette;
  demoStage: number;
  pinToggle: boolean;
  saveSheetAnim: Animated.Value;
  resepSelectAnim: Animated.Value;
  pinToggleAnim: Animated.Value;
  hintBobAnim: Animated.Value;
  hintFloatStyle: {
    transform: { translateY: Animated.AnimatedInterpolation<string | number> }[];
  };
  onTogglePin: () => void;
  onSelectResep: () => void;
  onCompleteSave: () => void;
}

export function OnboardingDemoSaveSheet({
  isDark,
  theme,
  demoStage,
  pinToggle,
  saveSheetAnim,
  resepSelectAnim,
  pinToggleAnim,
  hintBobAnim,
  hintFloatStyle,
  onTogglePin,
  onSelectResep,
  onCompleteSave,
}: OnboardingDemoSaveSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const safeBottomPadding = Math.max(insets.bottom, 16) + 22;
  const maxSheetHeight = Math.round(windowHeight * 0.84);

  return (
    <Animated.View
      style={[
        styles.fakeSheet,
        styles.saveDemoSheet,
        {
          backgroundColor: isDark ? "#242220" : "#FFFFFF",
          borderColor: isDark ? "#4A4640" : "#000000",
          paddingBottom: safeBottomPadding,
          maxHeight: maxSheetHeight,
          opacity: saveSheetAnim,
          transform: [
            {
              translateY: saveSheetAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [260, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.sheetHandleBar} />
      <ScrollView
        style={styles.saveDemoScroll}
        contentContainerStyle={styles.saveDemoScrollContent}
        showsVerticalScrollIndicator={false}
      >
      <Text style={[styles.fakeSheetTitle, { color: theme.text }]}>
        Simpan ke SimpanIn
      </Text>
      <View
        style={[
          styles.urlBox,
          {
            backgroundColor: isDark ? "#1E1C1A" : "#EEEAE4",
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        <PlatformLogo platform="instagram" size={16} />
        <Text
          style={[styles.urlBoxText, { color: theme.textMuted }]}
          numberOfLines={1}
        >
          https://www.instagram.com/reel/resep-15-menit
        </Text>
      </View>

      <TouchableOpacity
        style={[
          styles.toggleLine,
          { borderColor: isDark ? "#3A3630" : "#000000" },
        ]}
        activeOpacity={0.85}
        onPress={() => {
          Haptics.selectionAsync();
          onTogglePin();
        }}
      >
        <Text style={[styles.toggleLabel, { color: theme.text }]}>
          Sematkan link ini
        </Text>
        <View
          style={[
            styles.toggleTrack,
            {
              backgroundColor: pinToggle
                ? "#A6E3D1"
                : isDark
                ? "#3A3630"
                : "#DDDDDD",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <Animated.View
            style={[
              styles.toggleThumb,
              {
                borderColor: isDark ? "#4A4640" : "#000000",
                transform: [
                  {
                    translateX: pinToggleAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 20],
                    }),
                  },
                ],
              },
            ]}
          />
        </View>
      </TouchableOpacity>

      <View style={styles.folderList}>
        {["Utama", "Resep", "Ide rumah", "Liburan"].map((folderName) => {
          const isResep = folderName === "Resep";
          const isSelected =
            (demoStage === 2 && folderName === "Utama") ||
            (demoStage >= 3 && isResep);
          return (
            <TouchableOpacity
              key={folderName}
              activeOpacity={isResep && demoStage === 2 ? 0.8 : 1}
              style={[
                styles.folderRow,
                {
                  borderColor: isDark ? "#2E2B28" : "#EAE5DC",
                },
                isSelected && {
                  backgroundColor: isDark ? "#3A321E" : "#FFF3C8",
                  borderColor: isDark ? "#7A6830" : "#000000",
                },
              ]}
              onPress={() => {
                if (isResep) {
                  onSelectResep();
                }
              }}
            >
              <View style={styles.folderRowLeft}>
                <Folder
                  size={18}
                  color={
                    isSelected
                      ? isDark
                        ? "#F7CB54"
                        : "#000000"
                      : theme.textMuted
                  }
                  strokeWidth={2.4}
                />
                <Text
                  style={[
                    styles.folderRowName,
                    { color: theme.text },
                    isSelected && styles.folderRowNameSelected,
                  ]}
                >
                  {folderName}
                </Text>
              </View>
              {isResep && demoStage === 2 && (
                <Animated.View style={[styles.folderHintBadge, hintFloatStyle]}>
                  <ArrowLeft size={11} color="#000000" strokeWidth={3} />
                  <Text style={styles.folderHintText}>Pilih ini</Text>
                </Animated.View>
              )}
              {isResep && demoStage >= 3 && (
                <Animated.View
                  style={{
                    opacity: resepSelectAnim,
                    transform: [
                      {
                        scale: resepSelectAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.4, 1],
                        }),
                      },
                    ],
                  }}
                >
                  <Check
                    size={16}
                    color={isDark ? "#F7CB54" : "#000000"}
                    strokeWidth={3}
                  />
                </Animated.View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.saveBtnWrapper}>
        {demoStage === 3 && (
          <Animated.View
            style={[
              styles.saveHintTooltip,
              {
                backgroundColor: isDark ? "#2E2B28" : "#FFFFFF",
                borderColor: isDark ? "#4A4640" : "#000000",
                opacity: resepSelectAnim,
                transform: [
                  {
                    translateY: Animated.add(
                      resepSelectAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [8, 0],
                      }),
                      hintBobAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, -3],
                      })
                    ),
                  },
                ],
              },
            ]}
          >
            <ArrowDown size={11} color={theme.text} strokeWidth={3} />
            <Text style={[styles.saveHintText, { color: theme.text }]}>
              Sekarang ketuk Simpan
            </Text>
          </Animated.View>
        )}
        <NeoButton
          variant={demoStage === 3 ? "yellow" : "secondary"}
          size="lg"
          disabled={demoStage !== 3}
          onPress={onCompleteSave}
        >
          {demoStage === 3 ? "Simpan ke Resep" : "Pilih folder Resep"}
        </NeoButton>
      </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fakeSheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 2.5,
    borderColor: "#000000",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 24,
    minHeight: 230,
    zIndex: 10,
  },
  sheetHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CFC9BF",
    alignSelf: "center",
    marginBottom: 14,
  },
  fakeSheetTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: "#000000",
    marginBottom: 18,
  },
  shareGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginTop: 18,
  },
  shareCol: {
    alignItems: "center",
    width: "22%",
    gap: 6,
  },
  shareIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#EEEAE4",
    borderWidth: 1.5,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  shareColText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#666158",
  },
  highlightAppBtn: {
    width: "24%",
    backgroundColor: "#FFE39A",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: "center",
    position: "relative",
    gap: 4,
    marginTop: -6,
  },
  highlightAppName: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  highlightTooltip: {
    position: "absolute",
    top: -34,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    zIndex: 10,
  },
  highlightTooltipText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
  saveDemoSheet: {
    flexShrink: 1,
  },
  saveDemoScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  saveDemoScrollContent: {
    paddingBottom: 6,
  },
  urlBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EEEAE4",
    borderWidth: 1.5,
    borderColor: "#000000",
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  urlBoxText: {
    flex: 1,
    fontSize: 11.5,
    color: "#666158",
    fontWeight: "600",
  },
  toggleLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: "#000000",
    marginBottom: 10,
  },
  toggleLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#000000",
  },
  toggleTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#DDDDDD",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  toggleThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  folderList: {
    gap: 6,
    marginBottom: 18,
  },
  folderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: "#E5E1DA",
    borderRadius: 10,
  },
  folderRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  folderRowName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#000000",
  },
  folderRowNameSelected: {
    fontWeight: "900",
  },
  folderHintBadge: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  folderHintText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
  saveBtnWrapper: {
    marginTop: "auto",
    position: "relative",
  },
  saveHintTooltip: {
    position: "absolute",
    top: -36,
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    zIndex: 10,
  },
  saveHintText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
});
