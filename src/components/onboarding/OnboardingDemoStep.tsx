import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Animated,
  Image,
  Easing,
} from "react-native";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Share2,
  Check,
  MessageSquare,
  Copy,
  MoreHorizontal,
  Folder,
  RotateCcw,
  ArrowDown,
  ArrowLeft,
  Clock,
} from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_LG } from "../../constants/theme";
import { SimpanInMascot } from "../ui/SimpanInMascot";
import { NeoButton } from "../ui/NeoButton";
import { PlatformLogo } from "../ui/PlatformLogo";
import {
  OnboardingHeader,
  type OnboardingSlideAnimatedStyle,
} from "./OnboardingChrome";

const ONBOARDING_RECIPE_IMG = require("../../../assets/onboarding-recipe.jpg");

interface OnboardingDemoStepProps {
  step: number;
  isDark: boolean;
  animatedSlideStyle: OnboardingSlideAnimatedStyle;
  onBack: () => void;
  onSkip: () => void;
  onNext: () => void;
}

export function OnboardingDemoStep({
  step,
  isDark,
  animatedSlideStyle,
  onBack,
  onSkip,
  onNext,
}: OnboardingDemoStepProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const useNative = Platform.OS !== "web";
  const [demoStage, setDemoStage] = useState(0);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showSaveSheet, setShowSaveSheet] = useState(false);
  const [pinToggle, setPinToggle] = useState(false);

  const backdropAnim = useRef(new Animated.Value(0)).current;
  const shareSheetAnim = useRef(new Animated.Value(0)).current;
  const saveSheetAnim = useRef(new Animated.Value(0)).current;
  const resepSelectAnim = useRef(new Animated.Value(0)).current;
  const pinToggleAnim = useRef(new Animated.Value(0)).current;
  const successAnim = useRef(new Animated.Value(0)).current;
  const hintBobAnim = useRef(new Animated.Value(0)).current;
  const isTransitioningRef = useRef(false);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hintBobAnim, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(hintBobAnim, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [hintBobAnim, useNative]);

  useEffect(() => {
    Animated.spring(pinToggleAnim, {
      toValue: pinToggle ? 1 : 0,
      tension: 140,
      friction: 14,
      overshootClamping: true,
      useNativeDriver: useNative,
    }).start();
  }, [pinToggle, pinToggleAnim, useNative]);

  useLayoutEffect(() => {
    if (demoStage === 4) {
      successAnim.setValue(0);
      Animated.spring(successAnim, {
        toValue: 1,
        tension: 76,
        friction: 8,
        useNativeDriver: useNative,
      }).start();
    }
  }, [demoStage, successAnim, useNative]);

  const openShareSheet = () => {
    if (isTransitioningRef.current || demoStage !== 0) return;
    isTransitioningRef.current = true;
    Haptics.selectionAsync();

    shareSheetAnim.setValue(0);
    backdropAnim.setValue(0);
    setShowShareSheet(true);
    setDemoStage(1);

    Animated.parallel([
      Animated.timing(backdropAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.spring(shareSheetAnim, {
        toValue: 1,
        tension: 82,
        friction: 12,
        overshootClamping: true,
        useNativeDriver: useNative,
      }),
    ]).start(() => {
      isTransitioningRef.current = false;
    });
  };

  const openSaveSheetFromShare = () => {
    if (isTransitioningRef.current || demoStage !== 1) return;
    isTransitioningRef.current = true;
    Haptics.selectionAsync();

    saveSheetAnim.setValue(0);
    resepSelectAnim.setValue(0);

    Animated.timing(shareSheetAnim, {
      toValue: 0,
      duration: 150,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: useNative,
    }).start(() => {
      setShowShareSheet(false);
      setShowSaveSheet(true);
      setDemoStage(2);

      Animated.spring(saveSheetAnim, {
        toValue: 1,
        tension: 80,
        friction: 12,
        overshootClamping: true,
        useNativeDriver: useNative,
      }).start(() => {
        isTransitioningRef.current = false;
      });
    });
  };

  const selectResepFolder = () => {
    if (isTransitioningRef.current || demoStage !== 2) return;
    Haptics.selectionAsync();
    setDemoStage(3);
    Animated.spring(resepSelectAnim, {
      toValue: 1,
      tension: 110,
      friction: 10,
      useNativeDriver: useNative,
    }).start();
  };

  const completeSaveDemo = () => {
    if (isTransitioningRef.current || demoStage !== 3) return;
    isTransitioningRef.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    Animated.parallel([
      Animated.timing(saveSheetAnim, {
        toValue: 0,
        duration: 170,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
    ]).start(() => {
      setShowSaveSheet(false);
      setDemoStage(4);
      isTransitioningRef.current = false;
    });
  };

  const resetDemo = () => {
    isTransitioningRef.current = false;
    backdropAnim.setValue(0);
    shareSheetAnim.setValue(0);
    saveSheetAnim.setValue(0);
    resepSelectAnim.setValue(0);
    setShowShareSheet(false);
    setShowSaveSheet(false);
    setPinToggle(false);
    setDemoStage(0);
  };

  const hintFloatStyle = {
    transform: [
      {
        translateY: hintBobAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -4],
        }),
      },
    ],
  };

  if (demoStage >= 4) {
    return (
      <SafeAreaView style={[styles.container, styles.demoBg]}>
        <OnboardingHeader
          step={step}
          darkSurface
          isDark={isDark}
          onBackPress={() => {
            Haptics.selectionAsync();
            resetDemo();
          }}
          backAccessibilityLabel="Ulangi demo"
          onSkip={onSkip}
        />

        <Animated.View
          style={[
            styles.demoSuccessContainer,
            animatedSlideStyle,
            { opacity: successAnim },
          ]}
        >
          <Animated.View
            style={[
              styles.successCircle,
              {
                transform: [
                  {
                    scale: successAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.55, 1],
                    }),
                  },
                  {
                    rotate: successAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["-14deg", "0deg"],
                    }),
                  },
                ],
              },
            ]}
          >
            <Check size={42} color="#000000" strokeWidth={3.5} />
          </Animated.View>
          <Text style={styles.demoSuccessTitle}>Tersimpan!</Text>
          <Text style={styles.demoSuccessSub}>
            Reel masuk ke koleksi "Resep"
          </Text>
          <NeoButton
            variant="yellow"
            size="lg"
            style={styles.demoSuccessBtn}
            onPress={onNext}
          >
            Lanjutkan
          </NeoButton>
          <TouchableOpacity
            style={styles.replayDemoBtn}
            onPress={() => {
              Haptics.selectionAsync();
              resetDemo();
            }}
          >
            <RotateCcw size={14} color="#C9C4BC" />
            <Text style={styles.replayDemoText}>Ulangi demo</Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, styles.demoBg]}>
      <OnboardingHeader
        step={step}
        darkSurface
        isDark={isDark}
        onBackPress={onBack}
        onSkip={onSkip}
      />

      {/* Simulated Reel Card (tetap tampil di belakang sheet agar realistis) */}
      <View style={styles.reel}>
        <Image
          source={ONBOARDING_RECIPE_IMG}
          style={styles.reelBgImage}
          resizeMode="cover"
        />
        <Svg
          pointerEvents="none"
          style={styles.reelBottomScrim}
          width="100%"
          height="100%"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="reelScrimGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity="0" />
              <Stop offset="0.48" stopColor="#000000" stopOpacity="0" />
              <Stop offset="0.72" stopColor="#000000" stopOpacity="0.42" />
              <Stop offset="1" stopColor="#000000" stopOpacity="0.86" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#reelScrimGrad)" />
        </Svg>

        <View style={styles.reelTopSource}>
          <PlatformLogo platform="instagram" size={18} />
          <Text style={styles.reelTopSourceText}>Reels</Text>
        </View>

        <View style={styles.reelTimeBadge}>
          <Clock size={12} color="#FFFFFF" strokeWidth={2.5} />
          <Text style={styles.reelTimeBadgeText}>15 mnt</Text>
        </View>

        <View style={styles.reelCopy}>
          <Text style={styles.reelAuthor}>@simpanin.demo</Text>
          <Text style={styles.reelTitle}>Resep makan malam kilat</Text>
          <Text style={styles.reelDesc}>
            5 sayuran, 1 wajan, 15 menit. Enak tanpa cucian menumpuk.
          </Text>
        </View>

        {demoStage === 0 && (
          <TouchableOpacity
            style={styles.shareDemoBtn}
            activeOpacity={0.85}
            onPress={openShareSheet}
          >
            <Animated.View style={[styles.shareTooltip, hintFloatStyle]}>
              <Text style={styles.shareTooltipText}>Ketuk Bagikan</Text>
              <ArrowDown size={11} color="#000000" strokeWidth={3} />
            </Animated.View>
            <Share2 size={22} color="#000000" />
            <Text style={styles.shareDemoText}>Bagikan</Text>
          </TouchableOpacity>
        )}

        {(showShareSheet || showSaveSheet) && (
          <Animated.View
            pointerEvents="none"
            style={[styles.reelBackdropDim, { opacity: backdropAnim }]}
          />
        )}
      </View>

      {/* Fake Sheet: Share Dialog */}
      {showShareSheet && (
        <Animated.View
          style={[
            styles.fakeSheet,
            {
              backgroundColor: isDark ? "#242220" : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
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
              <Text
                style={[styles.shareColText, { color: theme.textSecondary }]}
              >
                Pesan
              </Text>
            </View>

            <TouchableOpacity
              style={styles.highlightAppBtn}
              activeOpacity={0.85}
              onPress={openSaveSheetFromShare}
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
              <Text
                style={[styles.shareColText, { color: theme.textSecondary }]}
              >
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
              <Text
                style={[styles.shareColText, { color: theme.textSecondary }]}
              >
                Lainnya
              </Text>
            </View>
          </View>
        </Animated.View>
      )}

      {/* Fake Sheet: Save to SimpanIn */}
      {showSaveSheet && (
        <Animated.View
          style={[
            styles.fakeSheet,
            styles.saveDemoSheet,
            {
              backgroundColor: isDark ? "#242220" : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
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
              setPinToggle(!pinToggle);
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
                      selectResepFolder();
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
                    <Animated.View
                      style={[styles.folderHintBadge, hintFloatStyle]}
                    >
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
              onPress={completeSaveDemo}
            >
              {demoStage === 3 ? "Simpan ke Resep" : "Pilih folder Resep"}
            </NeoButton>
          </View>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  demoBg: {
    backgroundColor: "#171717",
  },
  reel: {
    flex: 1,
    marginHorizontal: 18,
    marginTop: 6,
    marginBottom: 18,
    backgroundColor: "#E76C41",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.16)",
    borderRadius: 20,
    position: "relative",
    overflow: "hidden",
  },
  reelBgImage: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
  reelBottomScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  reelTopSource: {
    position: "absolute",
    top: 14,
    left: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(0,0,0,0.48)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    zIndex: 2,
  },
  reelTopSourceText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  reelTimeBadge: {
    position: "absolute",
    top: 14,
    right: 14,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    zIndex: 2,
  },
  reelTimeBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  reelCopy: {
    position: "absolute",
    bottom: 24,
    left: 16,
    width: "68%",
    zIndex: 2,
  },
  reelAuthor: {
    fontSize: 12,
    fontWeight: "800",
    color: "#FFFFFF",
    opacity: 0.9,
  },
  reelTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: "#FFFFFF",
    marginVertical: 4,
  },
  reelDesc: {
    fontSize: 12,
    color: "#FFFFFF",
    lineHeight: 16,
    opacity: 0.9,
  },
  reelBackdropDim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    zIndex: 4,
  },
  shareDemoBtn: {
    position: "absolute",
    right: 16,
    bottom: 44,
    backgroundColor: "#FFFFFF",
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 3,
  },
  shareDemoText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#000000",
    marginTop: 2,
  },
  shareTooltip: {
    position: "absolute",
    top: -36,
    right: -4,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  shareTooltipText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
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
    minHeight: 380,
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
  toggleTrackOn: {
    backgroundColor: "#A6E3D1",
  },
  toggleThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  toggleThumbOn: {
    transform: [{ translateX: 20 }],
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
  folderRowSelected: {
    backgroundColor: "#FFF3C8",
    borderWidth: 1.5,
    borderColor: "#000000",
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
  demoSuccessContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  successCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#A6E3D1",
    borderWidth: 3,
    borderColor: "#000000",
    ...NEO_SHADOW_LG,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  demoSuccessTitle: {
    fontSize: 34,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  demoSuccessSub: {
    fontSize: 15,
    color: "#C9C4BC",
    marginTop: 6,
    textAlign: "center",
  },
  demoSuccessBtn: {
    marginTop: 28,
    width: "100%",
    maxWidth: 260,
  },
  replayDemoBtn: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  replayDemoText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#C9C4BC",
  },
});
