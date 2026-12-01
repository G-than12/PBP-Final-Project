import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Animated,
  Image,
  PanResponder,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ChevronLeft,
  Share2,
  Check,
  X,
  Sparkles,
  MessageSquare,
  Copy,
  MoreHorizontal,
  Folder,
  ShieldCheck,
  Lightbulb,
  RotateCcw,
} from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM, NEO_SHADOW_LG } from "../src/constants/theme";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { NeoButton } from "../src/components/ui/NeoButton";
import { PlatformLogo } from "../src/components/ui/PlatformLogo";
import {
  requestNotificationPermission,
  sendImmediateTestNotification,
} from "../src/utils/notificationManager";

const ONBOARDING_RECIPE_IMG = require("../assets/onboarding-recipe.jpg");
const ONBOARDING_READING_NOOK_IMG = require("../assets/onboarding-reading-nook.jpg");
const ONBOARDING_KYOTO_IMG = require("../assets/onboarding-kyoto.jpg");

const SCATTERED_PLATFORMS = [
  { name: "Instagram", platform: "instagram", posStyle: "f1" as const },
  { name: "TikTok", platform: "tiktok", posStyle: "f2" as const },
  { name: "X", platform: "x", posStyle: "f3" as const },
  { name: "Chrome", platform: "chrome", posStyle: "f4" as const },
  { name: "Threads", platform: "threads", posStyle: "f5" as const },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const isOnboarded = useSimpanInStore((state) => state.isOnboarded);
  const setOnboarded = useSimpanInStore((state) => state.setOnboarded);
  const resetToCleanDatabase = useSimpanInStore((state) => state.resetToCleanDatabase);
  const setNotificationsEnabled = useSimpanInStore((state) => state.setNotificationsEnabled);
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const [step, setStep] = useState(0);
  const [demoStage, setDemoStage] = useState(0);
  const [pinToggle, setPinToggle] = useState(false);
  const [focusCard, setFocusCard] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const prevStepRef = useRef(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const slideAnim = useRef(new Animated.Value(1)).current;
  const ambientAnim = useRef(new Animated.Value(0)).current;
  const sheetAnim = useRef(new Animated.Value(0)).current;
  const focusAnim = useRef(new Animated.Value(1)).current;
  const focusPanX = useRef(new Animated.Value(0)).current;
  const isFocusAnimatingRef = useRef(false);
  const focusCardRef = useRef(0);
  const stepRef = useRef(0);
  focusCardRef.current = focusCard;
  stepRef.current = step;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ambientAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(ambientAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [ambientAnim]);

  useEffect(() => {
    const dir = step >= prevStepRef.current ? 1 : -1;
    setSlideDir(dir);
    prevStepRef.current = step;
    slideAnim.setValue(0);
    Animated.spring(slideAnim, {
      toValue: 1,
      tension: 78,
      friction: 9,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [step, slideAnim]);

  useEffect(() => {
    if (demoStage >= 1 && demoStage <= 3) {
      sheetAnim.setValue(0);
      Animated.spring(sheetAnim, {
        toValue: 1,
        tension: 80,
        friction: 9,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    }
  }, [demoStage, sheetAnim]);

  useEffect(() => {
    focusPanX.setValue(0);
    focusAnim.setValue(0);
    Animated.spring(focusAnim, {
      toValue: 1,
      tension: 92,
      friction: 9,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [focusCard, focusAnim, focusPanX]);

  const advanceFocusCard = (direction: -1 | 1 = -1) => {
    if (isFocusAnimatingRef.current) return;
    isFocusAnimatingRef.current = true;
    Haptics.selectionAsync();
    Animated.timing(focusPanX, {
      toValue: direction * 400,
      duration: 185,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(() => {
      setFocusCard((c) => c + 1);
      isFocusAnimatingRef.current = false;
    });
  };

  const focusPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        !isFocusAnimatingRef.current &&
        Math.abs(gesture.dx) > 8 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        if (focusCardRef.current === 0 && gesture.dx > 0) {
          focusPanX.setValue(gesture.dx * 0.22);
          return;
        }
        focusPanX.setValue(gesture.dx);
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -80 || gesture.vx < -0.5) {
          advanceFocusCard(-1);
        } else if (
          focusCardRef.current > 0 &&
          (gesture.dx > 80 || gesture.vx > 0.5)
        ) {
          isFocusAnimatingRef.current = true;
          Haptics.selectionAsync();
          Animated.timing(focusPanX, {
            toValue: 400,
            duration: 170,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== "web",
          }).start(() => {
            setFocusCard((c) => Math.max(0, c - 1));
            isFocusAnimatingRef.current = false;
          });
        } else {
          Animated.spring(focusPanX, {
            toValue: 0,
            tension: 110,
            friction: 8,
            useNativeDriver: Platform.OS !== "web",
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(focusPanX, {
          toValue: 0,
          tension: 110,
          friction: 8,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      },
    })
  ).current;

  const focusDragProgress = focusPanX.interpolate({
    inputRange: [-200, 0, 200],
    outputRange: [1, 0, 1],
    extrapolate: "clamp",
  });

  const finishOnboarding = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const wasFirstTime = !isOnboarded;
    if (wasFirstTime) {
      resetToCleanDatabase();
    }
    setOnboarded(true);
    if (wasFirstTime) {
      router.replace("/auth?from=onboarding");
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home");
    }
  };

  const nextStep = () => {
    Haptics.selectionAsync();
    setStep((s) => {
      const next = Math.min(7, s + 1);
      if (next === 3) setDemoStage(0);
      if (next === 5) setFocusCard(0);
      return next;
    });
  };

  const prevStep = () => {
    Haptics.selectionAsync();
    setStep((s) => {
      const prev = Math.max(0, s - 1);
      if (prev === 3) setDemoStage(0);
      if (prev === 5) setFocusCard(0);
      return prev;
    });
  };

  const skipToFinal = () => {
    Haptics.selectionAsync();
    setStep(7);
  };

  const goToStep = (target: number) => {
    const clamped = Math.max(0, Math.min(7, target));
    if (clamped === stepRef.current) return;
    Haptics.selectionAsync();
    if (clamped === 3) setDemoStage(0);
    if (clamped === 5) setFocusCard(0);
    setStep(clamped);
  };

  const slidePanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -55 || gesture.vx < -0.45) {
          goToStep(stepRef.current + 1);
        } else if (gesture.dx > 55 || gesture.vx > 0.45) {
          goToStep(stepRef.current - 1);
        }
      },
    })
  ).current;

  const ambientFloatY = ambientAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  const ambientFloatAltY = ambientAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-5, 3],
  });

  const animatedSlideStyle = {
    opacity: slideAnim,
    transform: [
      {
        translateX: slideAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [slideDir * 24, 0],
        }),
      },
    ],
  };

  // ==========================================
  // STEP 3: INTERACTIVE DEMO (Instagram Reel)
  // ==========================================
  if (step === 3) {
    const demoData = [
      ["Resep makan malam kilat", "5 sayuran, 1 wajan, 15 menit. Enak tanpa cucian menumpuk."],
      ["Ide sudut baca yang nyaman", "Lampu, kursi, dan rak. Mudah dibuat."],
      ["Tips liburan ke Kyoto: datang pagi-pagi", "Kunjungi Higashiyama jam 7 pagi."],
    ];

    if (demoStage >= 4) {
      return (
        <SafeAreaView style={[styles.container, styles.demoBg]}>
          <View style={styles.onboardTop}>
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                setDemoStage(0);
              }}
              style={styles.plainBtn}
              accessibilityLabel="Ulangi demo"
            >
              <ChevronLeft size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <View
              style={[
                styles.stepBadge,
                {
                  backgroundColor: "#2A2724",
                  borderColor: "#4A4640",
                },
              ]}
            >
              <Text style={[styles.stepBadgeText, { color: "#FFFFFF" }]}>
                {step + 1} / 8
              </Text>
            </View>
            <TouchableOpacity onPress={skipToFinal}>
              <Text style={[styles.textBtn, { color: "#FFFFFF" }]}>Lewati</Text>
            </TouchableOpacity>
          </View>

          <Animated.View style={[styles.demoSuccessContainer, animatedSlideStyle]}>
            <View style={styles.successCircle}>
              <Check size={42} color="#000000" strokeWidth={3.5} />
            </View>
            <Text style={styles.demoSuccessTitle}>Tersimpan!</Text>
            <Text style={styles.demoSuccessSub}>
              Reel masuk ke koleksi "Resep"
            </Text>
            <NeoButton
              variant="yellow"
              size="lg"
              style={styles.demoSuccessBtn}
              onPress={nextStep}
            >
              Lanjutkan →
            </NeoButton>
            <TouchableOpacity
              style={styles.replayDemoBtn}
              onPress={() => {
                Haptics.selectionAsync();
                setDemoStage(0);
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
        {/* Top Header Dark */}
        <View style={styles.onboardTop}>
          <TouchableOpacity onPress={prevStep} style={styles.plainBtn}>
            <ChevronLeft size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View
            style={[
              styles.stepBadge,
              {
                backgroundColor: "#2A2724",
                borderColor: "#4A4640",
              },
            ]}
          >
            <Text style={[styles.stepBadgeText, { color: "#FFFFFF" }]}>
              {step + 1} / 8
            </Text>
          </View>
          <TouchableOpacity onPress={skipToFinal}>
            <Text style={[styles.textBtn, { color: "#FFFFFF" }]}>Lewati</Text>
          </TouchableOpacity>
        </View>

        {/* Demo Try Banner */}
        <View style={styles.tryBanner}>
          <Text style={styles.tryBannerText}>
            Coba sekarang · simpan reel ini ke SimpanIn
          </Text>
        </View>

        {/* Simulated Reel Card (tetap tampil di belakang sheet agar realistis) */}
        <View style={styles.reel}>
          <Image
            source={ONBOARDING_RECIPE_IMG}
            style={styles.reelBgImage}
            resizeMode="cover"
          />
          <View style={styles.reelBottomScrim} />

          <View style={styles.reelTopSource}>
            <PlatformLogo platform="instagram" size={18} />
            <Text style={styles.reelTopSourceText}>Reels</Text>
          </View>

          <View style={styles.reelTimeBadge}>
            <Text style={styles.reelTimeBadgeText}>⏱ 15 MENIT</Text>
          </View>

          <View style={styles.reelCopy}>
            <Text style={styles.reelAuthor}>@simpanin.demo</Text>
            <Text style={styles.reelTitle}>{demoData[0][0]}</Text>
            <Text style={styles.reelDesc}>{demoData[0][1]}</Text>
          </View>

          {demoStage === 0 && (
            <TouchableOpacity
              style={styles.shareDemoBtn}
              activeOpacity={0.85}
              onPress={() => {
                Haptics.selectionAsync();
                setDemoStage(1);
              }}
            >
              <View style={styles.shareTooltip}>
                <Text style={styles.shareTooltipText}>Ketuk Bagikan ↓</Text>
              </View>
              <Share2 size={22} color="#000000" />
              <Text style={styles.shareDemoText}>Bagikan</Text>
            </TouchableOpacity>
          )}

          {demoStage >= 1 && <View style={styles.reelBackdropDim} />}
        </View>

        {/* Fake Sheet: Share Dialog */}
        {demoStage === 1 && (
          <Animated.View
            style={[
              styles.fakeSheet,
              {
                backgroundColor: isDark ? "#242220" : "#FFFFFF",
                borderColor: isDark ? "#4A4640" : "#000000",
                opacity: sheetAnim,
                transform: [
                  {
                    translateY: sheetAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [48, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.sheetHandleBar} />
            <Text style={[styles.fakeSheetTitle, { color: theme.text }]}>
              Membagikan link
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
                onPress={() => {
                  Haptics.selectionAsync();
                  setDemoStage(2);
                }}
              >
                <View style={styles.highlightTooltip}>
                  <Text style={styles.highlightTooltipText}>↓ Ketuk SimpanIn</Text>
                </View>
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
        {demoStage >= 2 && (
          <Animated.View
            style={[
              styles.fakeSheet,
              styles.saveDemoSheet,
              {
                backgroundColor: isDark ? "#242220" : "#FFFFFF",
                borderColor: isDark ? "#4A4640" : "#000000",
                opacity: sheetAnim,
                transform: [
                  {
                    translateY: sheetAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [48, 0],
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
                    backgroundColor: isDark ? "#3A3630" : "#DDDDDD",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                  pinToggle && styles.toggleTrackOn,
                ]}
              >
                <View
                  style={[
                    styles.toggleThumb,
                    { borderColor: isDark ? "#4A4640" : "#000000" },
                    pinToggle && styles.toggleThumbOn,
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
                    style={[
                      styles.folderRow,
                      { borderColor: isDark ? "#3A3630" : "#E5E1DA" },
                      isSelected && [
                        styles.folderRowSelected,
                        {
                          backgroundColor: isDark ? "#3A321E" : "#FFF3C8",
                          borderColor: isDark ? "#7A6830" : "#000000",
                        },
                      ],
                    ]}
                    onPress={() => {
                      if (isResep) {
                        Haptics.selectionAsync();
                        setDemoStage(3);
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
                      <View style={styles.folderHintBadge}>
                        <Text style={styles.folderHintText}>← Pilih ini</Text>
                      </View>
                    )}
                    {isResep && demoStage >= 3 && (
                      <Check size={16} color={isDark ? "#F7CB54" : "#000000"} strokeWidth={3} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.saveBtnWrapper}>
              {demoStage === 3 && (
                <View
                  style={[
                    styles.saveHintTooltip,
                    {
                      backgroundColor: isDark ? "#2E2B28" : "#FFFFFF",
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                >
                  <Text style={[styles.saveHintText, { color: theme.text }]}>
                    ↓ Sekarang ketuk Simpan
                  </Text>
                </View>
              )}
              <NeoButton
                variant={demoStage === 3 ? "yellow" : "secondary"}
                size="lg"
                disabled={demoStage !== 3}
                onPress={() => {
                  if (demoStage === 3) {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    setDemoStage(4);
                  }
                }}
              >
                {demoStage === 3 ? 'Simpan ke "Resep"' : 'Pilih folder "Resep" dulu'}
              </NeoButton>
            </View>
          </Animated.View>
        )}
      </SafeAreaView>
    );
  }

  // ==========================================
  // STEP 5: INTERACTIVE FOCUS MODE WALKTHROUGH
  // ==========================================
  if (step === 5) {
    const focusItems = [
      {
        source: "Instagram",
        collection: "Resep",
        title: "Resep makan malam kilat",
        desc: "5 bahan sayur, 1 wajan, siap dalam 15 menit tanpa cucian menumpuk.",
        image: ONBOARDING_RECIPE_IMG,
        tag: "# masakan",
      },
      {
        source: "Pinterest",
        collection: "Ide rumah",
        title: "Ide sudut baca minimalis di kamar",
        desc: "Kursi kayu hangat, lampu berdiri, dan rak buku untuk sudut santai.",
        image: ONBOARDING_READING_NOOK_IMG,
        tag: "# interior",
      },
      {
        source: "YouTube",
        collection: "Liburan",
        title: "Rute jalan pagi di Kyoto sebelum ramai",
        desc: "Susuri lorong batu Ninenzaka dan Higashiyama mulai pukul 07.00 pagi.",
        image: ONBOARDING_KYOTO_IMG,
        tag: "# jepang",
      },
    ];

    if (focusCard >= 3) {
      return (
        <SafeAreaView style={[styles.container, styles.focusScreen]}>
          <View style={styles.focusHead}>
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                setFocusCard(2);
              }}
              style={styles.plainBtn}
            >
              <ChevronLeft size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <View
              style={[
                styles.stepBadge,
                { backgroundColor: "#2A2724", borderColor: "#4A4640" },
              ]}
            >
              <Text style={[styles.stepBadgeText, { color: "#FFFFFF" }]}>
                6 / 8
              </Text>
            </View>
            <TouchableOpacity
              style={styles.focusCloseBtn}
              onPress={nextStep}
            >
              <X size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.focusCompleteCenter}>
            <View style={styles.successCircle}>
              <Check size={44} color="#000000" strokeWidth={3.5} />
            </View>
            <Text style={styles.completeTitle}>Semua Simpanan Selesai Ditinjau!</Text>
            <Text style={styles.completeSub}>Kerja bagus. Daftar bacaanmu kini lebih rapi.</Text>
            <NeoButton
              variant="yellow"
              size="lg"
              style={{ width: "100%", maxWidth: 300, marginTop: 24 }}
              onPress={nextStep}
            >
              Lanjutkan →
            </NeoButton>
          </View>
        </SafeAreaView>
      );
    }

    const item = focusItems[focusCard];
    const nextFocusItem = focusCard < focusItems.length - 1 ? focusItems[focusCard + 1] : null;

    const renderFocusCardBody = (cardItem: (typeof focusItems)[number]) => (
      <>
        <View style={styles.focusVisualBox}>
          <Image
            source={cardItem.image}
            style={styles.focusVisualImage}
            resizeMode="cover"
          />
        </View>

        <View style={styles.focusMetaRow}>
          <View style={styles.focusSourceRow}>
            <PlatformLogo platform={cardItem.source} size={16} />
            <Text
              style={[
                styles.focusSourceText,
                { color: isDark ? "#D1CCC2" : "#44403C" },
              ]}
            >
              {cardItem.source}
            </Text>
          </View>
          <View style={styles.focusCollectionBadge}>
            <Text style={styles.focusCollectionText}>{cardItem.collection}</Text>
          </View>
        </View>

        <Text
          style={[
            styles.focusCardTitle,
            { color: isDark ? "#FFFFFF" : "#000000" },
          ]}
        >
          {cardItem.title}
        </Text>
        <Text
          style={[
            styles.focusCardDesc,
            { color: isDark ? "#D1CCC2" : "#555555" },
          ]}
        >
          {cardItem.desc}
        </Text>

        {cardItem.tag && (
          <View
            style={[
              styles.focusTagBadge,
              { backgroundColor: isDark ? "#33302C" : "#EEEEEE" },
            ]}
          >
            <Text
              style={[
                styles.focusTagText,
                { color: isDark ? "#FFFFFF" : "#000000" },
              ]}
            >
              {cardItem.tag}
            </Text>
          </View>
        )}
      </>
    );

    return (
      <SafeAreaView style={[styles.container, styles.focusScreen]}>
        <View style={styles.focusHead}>
          <TouchableOpacity onPress={prevStep} style={styles.plainBtn}>
            <ChevronLeft size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.focusHeadCenter}>
            <Text style={styles.focusHeadSmall}>MODE FOKUS · 6 / 8</Text>
            <Text style={styles.focusHeadCount}>0{focusCard + 1} / 03</Text>
          </View>
          <TouchableOpacity
            style={styles.focusCloseBtn}
            onPress={nextStep}
            accessibilityLabel="Lewati simulasi fokus"
          >
            <X size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.focusScrollContent}
        >
          {/* 3 Progress Bars */}
          <View style={styles.progressBars}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[
                  styles.progressBarSeg,
                  i <= focusCard && styles.progressBarSegDone,
                ]}
              />
            ))}
          </View>

          {/* Neobrutalist Stacked & Swipeable Focus Card */}
          <View style={styles.focusDeckWrapper}>
            {nextFocusItem && (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.focusStackedBack,
                  {
                    opacity: focusDragProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.85, 1],
                    }),
                    transform: [
                      {
                        scale: focusDragProgress.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.94, 0.99],
                        }),
                      },
                      {
                        translateY: focusDragProgress.interpolate({
                          inputRange: [0, 1],
                          outputRange: [12, 2],
                        }),
                      },
                      {
                        rotate: focusDragProgress.interpolate({
                          inputRange: [0, 1],
                          outputRange: ["2.5deg", "-0.5deg"],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.focusCard,
                    {
                      backgroundColor: isDark ? "#242220" : "#FFFFFF",
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                >
                  {renderFocusCardBody(nextFocusItem)}
                </View>
              </Animated.View>
            )}

            <Animated.View
              {...focusPanResponder.panHandlers}
              style={{
                width: "100%",
                zIndex: 2,
                opacity: Animated.multiply(
                  focusAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.82, 1],
                  }),
                  focusPanX.interpolate({
                    inputRange: [-360, 0, 360],
                    outputRange: [0.45, 1, 0.45],
                    extrapolate: "clamp",
                  })
                ),
                transform: [
                  { translateX: focusPanX },
                  {
                    translateY: focusAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                  {
                    scale: focusAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.95, 1],
                    }),
                  },
                  {
                    rotate: focusPanX.interpolate({
                      inputRange: [-220, 0, 220],
                      outputRange: ["-9deg", "-1deg", "8deg"],
                      extrapolate: "clamp",
                    }),
                  },
                ],
              }}
            >
              <TouchableOpacity
                style={[
                  styles.focusCard,
                  {
                    backgroundColor: isDark ? "#242220" : "#FFFFFF",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
                activeOpacity={0.92}
                onPress={() => advanceFocusCard(-1)}
              >
                {renderFocusCardBody(item)}
              </TouchableOpacity>
            </Animated.View>
          </View>

          <View style={styles.focusHelpArea}>
            <Text style={styles.focusHelpDesc}>
              Mode Fokus membantumu meninjau simpanan satu per satu—buka yang penting, rapikan sisanya.
            </Text>
            <Text style={styles.focusHelpAction}>
              {focusCard === 2
                ? "Geser atau ketuk kartu untuk selesai →"
                : "Geser atau ketuk kartu untuk lanjut →"}
            </Text>
            <NeoButton
              variant="yellow"
              size="md"
              style={{ marginTop: 14, width: "100%" }}
              onPress={() => advanceFocusCard(-1)}
            >
              {focusCard === 2 ? "Selesai Meninjau" : "Lanjut Kartu Berikutnya"}
            </NeoButton>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==========================================
  // STEP 7: READY SCREEN
  // ==========================================
  if (step === 7) {
    const coreValues = [
      {
        icon: <Share2 size={20} color="#000000" strokeWidth={2.4} />,
        bg: "#F7CB54",
        title: "Simpan Cepat lewat Menu Bagikan",
        desc: "Bagikan link langsung dari browser atau media sosial favoritmu ke SimpanIn dalam satu ketukan.",
      },
      {
        icon: <Folder size={20} color="#000000" strokeWidth={2.4} />,
        bg: "#A6E3D1",
        title: "Koleksi Rapi & Terstruktur",
        desc: "Kelompokkan simpanan berdasarkan topik agar selalu mudah kamu temukan saat dibutuhkan.",
      },
      {
        icon: <Sparkles size={20} color="#000000" strokeWidth={2.4} />,
        bg: "#FFD180",
        title: "Mode Fokus & Tinjauan Santai",
        desc: "Tinjau link satu per satu agar konten dan inspirasi penting tidak sekadar menumpuk.",
      },
      {
        icon: <ShieldCheck size={20} color="#000000" strokeWidth={2.4} />,
        bg: "#B5D5F5",
        title: "Local-First & Siap Sinkronisasi",
        desc: "Data tersimpan aman secara lokal di perangkatmu terlebih dahulu, bebas pelacak, dan siap dicadangkan atau disinkronkan.",
      },
    ];

    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.onboardTop}>
          <TouchableOpacity onPress={prevStep} style={styles.plainBtn}>
            <ChevronLeft size={24} color={theme.text} />
          </TouchableOpacity>
          <View
            style={[
              styles.stepBadge,
              {
                backgroundColor: isDark ? "#2A2724" : "#FFFFFF",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <Text style={[styles.stepBadgeText, { color: theme.text }]}>
              8 / 8
            </Text>
          </View>
          <View style={styles.plainBtn} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.readyScrollContent}
        >
          <Animated.View style={[styles.readyCenter, animatedSlideStyle]}>
            <SimpanInMascot size={60} />
            <Text style={[styles.readyTitle, { color: theme.text }]}>
              Semua Siap, Waktunya Rapi!
            </Text>
            <Text style={[styles.readySub, { color: theme.textSecondary }]}>
              Satu tempat terpusat untuk semua link, artikel, dan inspirasi pentingmu. Selamat tinggal tumpukan tab dan screenshot.
            </Text>

            {/* Core Values Card */}
            <View
              style={[
                styles.readyCardBox,
                {
                  backgroundColor: theme.card,
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
            >
              {coreValues.map((item, idx) => (
                <View
                  key={item.title}
                  style={[
                    styles.readyRowItem,
                    idx < coreValues.length - 1 && [
                      styles.readyRowBorder,
                      { borderBottomColor: isDark ? "#3A3630" : "#EAE6DE" },
                    ],
                  ]}
                >
                  <View style={[styles.readyIconBadge, { backgroundColor: item.bg }]}>
                    {item.icon}
                  </View>
                  <View style={styles.readyTextCol}>
                    <Text style={[styles.readyItemTitle, { color: theme.text }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.readyItemDesc, { color: theme.textSecondary }]}>
                      {item.desc}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Quick Practical Tip */}
            <View
              style={[
                styles.quickTipCard,
                {
                  backgroundColor: isDark ? "#282522" : "#F5F0E8",
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
            >
              <View style={styles.quickTipHeader}>
                <Lightbulb
                  size={15}
                  color={isDark ? "#F7CB54" : "#000000"}
                  strokeWidth={2.5}
                />
                <Text style={[styles.quickTipBadgeText, { color: theme.text }]}>
                  TIPS AWAL
                </Text>
              </View>
              <Text style={[styles.quickTipBody, { color: isDark ? "#D1CCC2" : "#44403C" }]}>
                Coba buka link artikel atau video yang sedang kamu nikmati, lalu pilih Bagikan (Share) langsung ke SimpanIn.
              </Text>
            </View>
          </Animated.View>

          {/* Action Section */}
          <View style={styles.readyActionSection}>
            <NeoButton
              variant="yellow"
              size="lg"
              style={styles.startAppBtn}
              onPress={() => {
                setIsProcessing(true);
                setTimeout(() => {
                  finishOnboarding();
                }, 300);
              }}
            >
              {isProcessing ? "Menyiapkan SimpanIn..." : "Mulai Gunakan SimpanIn →"}
            </NeoButton>

            <View style={styles.dots}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.dotItem,
                    { backgroundColor: isDark ? "#4A4640" : "#C9C4BC" },
                    i === step && [
                      styles.dotItemActive,
                      { backgroundColor: isDark ? "#F7CB54" : "#111111" },
                    ],
                  ]}
                />
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==========================================
  // REGULAR SLIDES (0, 1, 2, 4, 6)
  // ==========================================
  const slides = [
    {
      title: "Disimpan, tapi jarang dibuka?",
      sub: 'Link menumpuk di mana-mana, screenshot tenggelam di galeri, dan tab browser dibiarkan terbuka untuk "nanti".',
      cta: "Ada cara yang lebih rapi →",
      art: "unopened",
    },
    {
      title: "Kamu menyimpannya.",
      highlight: "Lalu hilang.",
      sub: "Saat benar-benar butuh referensinya, kamu lupa dulu menyimpannya di aplikasi mana.",
      cta: "Sering mengalaminya →",
      art: "scattered",
    },
    {
      title: "Kenalkan, SimpanIn.",
      sub: "Satu rumah untuk semua tautan pentingmu. Simpan sekali, temukan lagi dalam hitungan detik.",
      cta: "Lihat cara kerjanya →",
      art: "meet",
    },
    {}, // Step 3
    {
      title: "Semudah itu. Langsung tersimpan.",
      sub: "Judul, foto sampul, dan sumber link langsung tersimpan rapi ke folder pilihanmu.",
      cta: "Lanjut ke fitur berikutnya →",
      art: "preview",
    },
    {}, // Step 5
    {
      title: "Ingin diingatkan secara berkala?",
      sub: "Dapatkan pengingat ringan sesekali agar tautan yang kamu simpan benar-benar sempat dibuka.",
      cta: "Nyalakan Pengingat",
      art: "notification",
    },
    {}, // Step 7
  ];

  const slide = slides[step];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Header */}
      <View style={styles.onboardTop}>
        {step > 0 ? (
          <TouchableOpacity onPress={prevStep} style={styles.plainBtn}>
            <ChevronLeft size={24} color={theme.text} />
          </TouchableOpacity>
        ) : (
          <View style={styles.plainBtn} />
        )}
        <View
          style={[
            styles.stepBadge,
            {
              backgroundColor: isDark ? "#2A2724" : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <Text style={[styles.stepBadgeText, { color: theme.text }]}>
            {step + 1} / 8
          </Text>
        </View>
        <TouchableOpacity onPress={skipToFinal}>
          <Text style={[styles.textBtn, { color: theme.text }]}>Lewati</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        {...slidePanResponder.panHandlers}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.regularScrollContent}
      >
        <Animated.View style={[styles.regularAnimatedBody, animatedSlideStyle]}>
          {/* Copy / Headings */}
          <View style={styles.onboardCopy}>
            {step === 1 ? (
              <View style={styles.titleWithHighlightRow}>
                <Text style={[styles.headlineTitle, { color: theme.text, marginBottom: 4 }]}>
                  {slide.title}
                </Text>
                <View
                  style={[
                    styles.highlightPill,
                    { borderColor: isDark ? "#F7CB54" : "#000000" },
                  ]}
                >
                  <Text style={styles.highlightPillText}>{slide.highlight}</Text>
                </View>
              </View>
            ) : (
              <Text style={[styles.headlineTitle, { color: theme.text }]}>
                {slide.title}
              </Text>
            )}
            <Text style={[styles.headlineSub, { color: theme.textSecondary }]}>
              {slide.sub}
            </Text>
          </View>

          {/* Slide Art Section */}
          <View style={styles.artSection}>
            {/* SLIDE 0: Unopened Art */}
            {slide.art === "unopened" && (
              <View style={styles.unopenedArtWrapper}>
                <View style={styles.unopenedCardContainer}>
                  <View
                    style={[
                      styles.saveCard,
                      {
                        backgroundColor: theme.card,
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                  >
                    <View style={styles.unopenedBadge}>
                      <Text style={styles.unopenedBadgeText}>BELUM DIBUKA</Text>
                    </View>
                    <View style={styles.miniFood}>
                      <Image
                        source={ONBOARDING_READING_NOOK_IMG}
                        style={styles.thumbCoverImage}
                        resizeMode="cover"
                      />
                    </View>
                    <Text
                      style={[styles.saveCardTimestamp, { color: theme.textMuted }]}
                    >
                      Disimpan 42 hari lalu
                    </Text>
                    <Text style={[styles.saveCardTitle, { color: theme.text }]}>
                      Ide sudut baca minimalis di kamar
                    </Text>
                  </View>
                  <Animated.View
                    style={[
                      styles.unopenedMascotPos,
                      { transform: [{ rotate: "10deg" }, { translateY: ambientFloatY }] },
                    ]}
                  >
                    <SimpanInMascot size={74} />
                  </Animated.View>
                </View>
              </View>
            )}

            {/* SLIDE 1: Scattered Badges Art */}
            {slide.art === "scattered" && (
              <View style={styles.scatteredWrapper}>
                {SCATTERED_PLATFORMS.map((item, idx) => (
                  <Animated.View
                    key={item.name}
                    style={[
                      styles.floatPill,
                      styles[item.posStyle],
                      {
                        backgroundColor: isDark ? "#2E2B28" : "#FFFFFF",
                        borderColor: isDark ? "#57524A" : "#000000",
                        transform: [
                          {
                            rotate:
                              item.posStyle === "f1"
                                ? "-7deg"
                                : item.posStyle === "f2"
                                ? "6deg"
                                : item.posStyle === "f3"
                                ? "-5deg"
                                : item.posStyle === "f4"
                                ? "5deg"
                                : "9deg",
                          },
                          {
                            translateY: idx % 2 === 0 ? ambientFloatY : ambientFloatAltY,
                          },
                        ],
                      },
                    ]}
                  >
                    <PlatformLogo platform={item.platform} size={18} />
                    <Text style={[styles.floatPillText, { color: theme.text }]}>
                      {item.name}
                    </Text>
                  </Animated.View>
                ))}

                <View
                  style={[
                    styles.saveCard,
                    styles.saveCardScattered,
                    {
                      backgroundColor: theme.card,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                >
                  <View style={styles.scatteredCardSourceRow}>
                    <PlatformLogo platform="threads" size={14} />
                    <Text
                      style={[
                        styles.saveCardCategoryLabel,
                        { color: theme.textMuted },
                      ]}
                    >
                      THREADS
                    </Text>
                  </View>
                  <Text style={[styles.saveCardTitle, { color: theme.text }]}>
                    Rute jalan pagi di Kyoto tanpa ramai
                  </Text>
                  <View style={[styles.miniFood, { height: 92 }]}>
                    <Image
                      source={ONBOARDING_KYOTO_IMG}
                      style={styles.thumbCoverImage}
                      resizeMode="cover"
                    />
                  </View>
                </View>
              </View>
            )}

            {/* SLIDE 2: Meet Mascot Art */}
            {slide.art === "meet" && (
              <View style={styles.meetWrapper}>
                <View style={styles.foundCardContainer}>
                  <Animated.View
                    style={[
                      styles.meetMascotPos,
                      { transform: [{ rotate: "-8deg" }, { translateY: ambientFloatY }] },
                    ]}
                  >
                    <SimpanInMascot size={88} />
                  </Animated.View>
                  <View
                    style={[
                      styles.foundCard,
                      {
                        backgroundColor: theme.card,
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                  >
                    <View style={styles.foundTopRow}>
                      <Text
                        style={[styles.foundCardCategory, { color: theme.textMuted }]}
                      >
                        TERSIMPAN DI SIMPANIN
                      </Text>
                      <View style={styles.foundFolderChip}>
                        <Text style={styles.foundFolderChipText}>Liburan</Text>
                      </View>
                    </View>
                    <Text style={[styles.foundCardTitle, { color: theme.text }]}>
                      Rute jalan pagi di Kyoto
                    </Text>
                    <View style={styles.foundCheckRow}>
                      <Check
                        size={18}
                        color={isDark ? "#34D399" : "#087E59"}
                        strokeWidth={3.5}
                      />
                      <Text
                        style={[
                          styles.foundCheckText,
                          { color: isDark ? "#34D399" : "#087E59" },
                        ]}
                      >
                        Langsung ketemu!
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* SLIDE 4: Preview Art */}
            {slide.art === "preview" && (
              <View style={styles.previewWrapper}>
                <View style={styles.previewCardContainer}>
                  <View
                    style={[
                      styles.detailPreviewCard,
                      {
                        backgroundColor: theme.card,
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                  >
                    <View style={styles.miniFoodBig}>
                      <Image
                        source={ONBOARDING_RECIPE_IMG}
                        style={styles.thumbCoverImage}
                        resizeMode="cover"
                      />
                      <View style={styles.thumbTimeChip}>
                        <Text style={styles.thumbTimeChipText}>15'</Text>
                      </View>
                    </View>
                    <View style={styles.previewSourceRow}>
                      <PlatformLogo platform="instagram" size={15} />
                      <Text
                        style={[styles.previewSourceText, { color: theme.textMuted }]}
                      >
                        instagram.com
                      </Text>
                    </View>
                    <Text style={[styles.previewTitleText, { color: theme.text }]}>
                      Resep makan malam kilat
                    </Text>
                    <View style={styles.previewCollectionTag}>
                      <Text style={styles.previewCollectionTagText}>Resep</Text>
                    </View>
                  </View>

                  <Animated.View
                    style={[
                      styles.previewSheetPill,
                      {
                        borderColor: isDark ? "#4A4640" : "#000000",
                        transform: [{ translateY: ambientFloatY }],
                      },
                    ]}
                  >
                    <SimpanInMascot small size={26} />
                    <Check size={17} color="#000000" strokeWidth={3} />
                  </Animated.View>
                </View>
              </View>
            )}

            {/* SLIDE 6: Lockscreen Notification Mockup */}
            {slide.art === "notification" && (
              <View
                style={[
                  styles.lockscreen,
                  { borderColor: isDark ? "#4A4640" : "#000000" },
                ]}
              >
                <View style={styles.lockDynamicIsland} />
                <Text style={styles.lockDate}>Selasa, 29 September</Text>
                <Text style={styles.lockTime}>9:41</Text>

                <View
                  style={[
                    styles.notificationBubble,
                    {
                      backgroundColor: isDark
                        ? "rgba(36, 34, 32, 0.96)"
                        : "rgba(255, 255, 255, 0.96)",
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                >
                  <SimpanInMascot small size={36} />
                  <View style={styles.notifTextCol}>
                    <Text
                      style={[
                        styles.notifStrong,
                        { color: isDark ? "#FFFFFF" : "#000000" },
                      ]}
                    >
                      SimpanIn · Pengingat Santai
                    </Text>
                    <Text
                      style={[
                        styles.notifPara,
                        { color: isDark ? "#D1CCC2" : "#333333" },
                      ]}
                    >
                      Ada simpanan yang belum sempat kamu baca. Luangkan 2 menit untuk melihatnya.
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        </Animated.View>
      </ScrollView>

      {/* Bottom Action Area */}
      <View style={styles.onboardBottom}>
        {step === 6 && (
          <NeoButton
            variant="secondary"
            size="lg"
            onPress={nextStep}
          >
            Lewati Dulu
          </NeoButton>
        )}

        <NeoButton
          variant="primary"
          size="lg"
          onPress={
            step === 6
              ? async () => {
                  try {
                    const granted = await requestNotificationPermission();
                    if (granted) {
                      setNotificationsEnabled(true);
                      await sendImmediateTestNotification(3);
                    }
                  } catch {
                    // ignore
                  }
                  nextStep();
                }
              : nextStep
          }
        >
          {slide.cta}
        </NeoButton>

        {/* Neobrutalist Dots */}
        <View style={styles.dots}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <TouchableOpacity
              key={i}
              onPress={() => goToStep(i)}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              accessibilityLabel={`Langkah ${i + 1}`}
            >
              <View
                style={[
                  styles.dotItem,
                  { backgroundColor: isDark ? "#4A4640" : "#C9C4BC" },
                  i === step && [
                    styles.dotItemActive,
                    { backgroundColor: isDark ? "#F7CB54" : "#111111" },
                  ],
                ]}
              />
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  onboardTop: {
    height: 52,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  plainBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
  },
  stepBadge: {
    borderWidth: 2,
    borderColor: "#000000",
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: "#FFFFFF",
    ...NEO_SHADOW_SM,
    borderRadius: 6,
  },
  stepBadgeText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  textBtn: {
    fontSize: 13,
    fontWeight: "800",
    color: "#000000",
    textDecorationLine: "underline",
  },
  regularScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
  },
  regularAnimatedBody: {
    flex: 1,
    justifyContent: "space-between",
  },
  onboardCopy: {
    alignItems: "center",
    paddingTop: 12,
    paddingHorizontal: 24,
    zIndex: 2,
  },
  headlineTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "900",
    letterSpacing: -0.8,
    textAlign: "center",
    color: "#000000",
    marginBottom: 10,
  },
  titleWithHighlightRow: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  highlightPill: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    transform: [{ rotate: "-1deg" }],
    ...NEO_SHADOW_SM,
  },
  highlightPillText: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "900",
    letterSpacing: -0.8,
    color: "#000000",
  },
  headlineSub: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "500",
    textAlign: "center",
    color: "#666158",
    maxWidth: 340,
  },
  artSection: {
    flex: 1,
    minHeight: 300,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    paddingVertical: 12,
  },
  onboardBottom: {
    paddingHorizontal: 22,
    paddingBottom: 20,
    paddingTop: 8,
    gap: 10,
    zIndex: 4,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingTop: 6,
  },
  dotItem: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#C9C4BC",
  },
  dotItemActive: {
    width: 22,
    backgroundColor: "#111111",
  },

  // ------------------------------------------
  // SLIDE ART STYLES
  // ------------------------------------------
  saveCard: {
    width: 240,
    borderWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
    ...NEO_SHADOW_LG,
    padding: 14,
    borderRadius: 14,
    transform: [{ rotate: "-3deg" }],
    gap: 8,
  },
  unopenedArtWrapper: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: 290,
  },
  unopenedCardContainer: {
    width: 240,
    position: "relative",
    alignItems: "center",
  },
  unopenedBadge: {
    backgroundColor: "#111111",
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 4,
  },
  unopenedBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  miniFood: {
    height: 118,
    backgroundColor: "#EF7E45",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    position: "relative",
  },
  thumbCoverImage: {
    width: "100%",
    height: "100%",
  },
  thumbTimeChip: {
    position: "absolute",
    bottom: 6,
    right: 6,
    backgroundColor: "rgba(0,0,0,0.75)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  thumbTimeChipText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  miniFoodNumber: {
    fontSize: 42,
    fontWeight: "900",
    color: "#FFFFFF",
    textShadowColor: "#000000",
    textShadowOffset: { width: 3, height: 3 },
    textShadowRadius: 0,
  },
  saveCardTimestamp: {
    fontSize: 11,
    color: "#8A8478",
    fontWeight: "600",
  },
  saveCardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#000000",
    lineHeight: 20,
  },
  unopenedMascotPos: {
    position: "absolute",
    right: -24,
    top: -28,
    transform: [{ rotate: "10deg" }],
  },

  // SCATTERED ART
  scatteredWrapper: {
    width: "100%",
    maxWidth: 344,
    height: 310,
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "center",
  },
  saveCardScattered: {
    width: 206,
    zIndex: 2,
  },
  scatteredCardSourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  saveCardCategoryLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#8A8478",
    letterSpacing: 0.5,
  },
  floatPill: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
    ...NEO_SHADOW_SM,
    borderRadius: 20,
    zIndex: 3,
  },
  floatPillText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#000000",
  },
  f1: {
    left: 6,
    top: 16,
    transform: [{ rotate: "-7deg" }],
  },
  f2: {
    right: 6,
    top: 14,
    transform: [{ rotate: "6deg" }],
  },
  f3: {
    left: 16,
    bottom: 18,
    transform: [{ rotate: "-5deg" }],
  },
  f4: {
    right: 10,
    bottom: 14,
    transform: [{ rotate: "5deg" }],
  },
  f5: {
    right: 2,
    top: 132,
    transform: [{ rotate: "9deg" }],
  },

  // MEET ART
  meetWrapper: {
    position: "relative",
    width: "100%",
    height: 290,
    alignItems: "center",
    justifyContent: "center",
  },
  foundCardContainer: {
    position: "relative",
    width: 278,
    alignItems: "center",
  },
  meetMascotPos: {
    position: "absolute",
    top: -46,
    left: 14,
    zIndex: 10,
    transform: [{ rotate: "-8deg" }],
  },
  foundCard: {
    width: 278,
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    ...NEO_SHADOW_LG,
    borderRadius: 14,
    transform: [{ rotate: "2deg" }],
    gap: 8,
  },
  foundTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  foundCardCategory: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    color: "#666158",
  },
  foundFolderChip: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  foundFolderChipText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
  foundCardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#000000",
  },
  foundCheckRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  foundCheckText: {
    fontSize: 15,
    fontWeight: "900",
    color: "#087E59",
  },

  // PREVIEW ART
  previewWrapper: {
    position: "relative",
    width: "100%",
    height: 315,
    alignItems: "center",
    justifyContent: "center",
  },
  previewCardContainer: {
    width: 270,
    position: "relative",
    alignItems: "center",
  },
  detailPreviewCard: {
    width: 270,
    padding: 14,
    borderWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
    ...NEO_SHADOW_LG,
    borderRadius: 14,
    gap: 8,
  },
  miniFoodBig: {
    height: 150,
    backgroundColor: "#EF7E45",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    position: "relative",
  },
  previewSourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  previewSourceText: {
    fontSize: 11.5,
    color: "#666158",
    fontWeight: "700",
  },
  previewTitleText: {
    fontSize: 17,
    fontWeight: "900",
    color: "#000000",
  },
  previewCollectionTag: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 4,
  },
  previewCollectionTagText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  previewSheetPill: {
    position: "absolute",
    bottom: -12,
    right: -12,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    ...NEO_SHADOW_SM,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
  },

  // LOCKSCREEN ART
  lockscreen: {
    width: 285,
    height: 310,
    borderWidth: 2.5,
    borderColor: "#000000",
    borderRadius: 28,
    backgroundColor: "#8FC9FF",
    ...NEO_SHADOW_LG,
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 18,
    paddingHorizontal: 14,
  },
  lockDynamicIsland: {
    width: 68,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#111111",
    marginBottom: 14,
  },
  lockDate: {
    fontSize: 12,
    fontWeight: "800",
    color: "#000000",
  },
  lockTime: {
    fontSize: 52,
    fontWeight: "900",
    color: "#000000",
    letterSpacing: -3,
    marginTop: 2,
  },
  notificationBubble: {
    marginTop: 34,
    width: "100%",
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  notifTextCol: {
    flex: 1,
  },
  notifStrong: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  notifPara: {
    fontSize: 11,
    lineHeight: 15,
    color: "#333333",
    marginTop: 2,
  },

  // ------------------------------------------
  // STEP 3: DEMO STYLES
  // ------------------------------------------
  demoBg: {
    backgroundColor: "#171717",
  },
  tryBanner: {
    marginHorizontal: 18,
    marginVertical: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    shadowColor: "#FFFFFF",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    borderRadius: 8,
    alignItems: "center",
  },
  tryBannerText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#111111",
  },
  reel: {
    flex: 1,
    marginHorizontal: 18,
    marginBottom: 18,
    backgroundColor: "#E76C41",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    borderRadius: 18,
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
    left: 0,
    right: 0,
    bottom: 0,
    height: "42%",
    backgroundColor: "rgba(0, 0, 0, 0.58)",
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
    backgroundColor: "rgba(0,0,0,0.52)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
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
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    width: 110,
    alignItems: "center",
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
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    width: 114,
    alignItems: "center",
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
    borderBottomWidth: 1,
    borderColor: "#E5E1DA",
    borderRadius: 8,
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
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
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
    top: -34,
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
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

  // ------------------------------------------
  // STEP 5: FOCUS MODE STYLES
  // ------------------------------------------
  focusScreen: {
    backgroundColor: "#121212",
  },
  focusCompleteCenter: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  completeTitle: {
    fontSize: 26,
    fontWeight: "900",
    color: "#FFFFFF",
    marginTop: 18,
    textAlign: "center",
  },
  completeSub: {
    fontSize: 14,
    color: "#AAAAAA",
    marginTop: 6,
    textAlign: "center",
  },
  focusHead: {
    height: 52,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  focusHeadCenter: {
    alignItems: "center",
  },
  focusHeadSmall: {
    color: "#F7CB54",
    fontSize: 10.5,
    fontWeight: "900",
    letterSpacing: 1,
  },
  focusHeadCount: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
    marginTop: 2,
  },
  focusCloseBtn: {
    borderWidth: 2,
    borderColor: "#FFFFFF",
    padding: 6,
    borderRadius: 8,
  },
  focusScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingBottom: 20,
    justifyContent: "space-between",
  },
  progressBars: {
    flexDirection: "row",
    gap: 6,
    marginVertical: 14,
  },
  progressBarSeg: {
    flex: 1,
    height: 5,
    backgroundColor: "#444444",
    borderRadius: 3,
  },
  progressBarSegDone: {
    backgroundColor: "#F7CB54",
  },
  focusDeckWrapper: {
    position: "relative",
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  focusStackedBack: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  focusCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 2.5,
    borderColor: "#000000",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#F7CB54",
    shadowOffset: { width: 7, height: 7 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  focusVisualBox: {
    height: 185,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#000000",
    overflow: "hidden",
    backgroundColor: "#22201E",
    marginBottom: 14,
  },
  focusVisualImage: {
    width: "100%",
    height: "100%",
  },
  focusMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  focusSourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  focusSourceText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#44403C",
  },
  focusCollectionBadge: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  focusCollectionText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  focusCardTitle: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "900",
    color: "#000000",
    marginBottom: 6,
  },
  focusCardDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#555555",
    marginBottom: 10,
  },
  focusTagBadge: {
    backgroundColor: "#EEEEEE",
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 4,
  },
  focusTagText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#000000",
  },
  focusHelpArea: {
    paddingTop: 20,
    paddingBottom: 12,
    alignItems: "center",
  },
  focusHelpDesc: {
    color: "#AAAAAA",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
  },
  focusHelpAction: {
    color: "#F7CB54",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 10,
    textAlign: "center",
  },

  // ------------------------------------------
  // STEP 7: READY SCREEN STYLES
  // ------------------------------------------
  readyScrollContent: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
  },
  readyCenter: {
    alignItems: "center",
  },
  readyTitle: {
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.5,
    textAlign: "center",
    color: "#000000",
    marginTop: 8,
    lineHeight: 27,
  },
  readySub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#666158",
    textAlign: "center",
    marginTop: 4,
    maxWidth: 340,
  },
  readyCardBox: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    ...NEO_SHADOW_SM,
    borderRadius: 14,
    marginTop: 14,
    overflow: "hidden",
  },
  readyRowItem: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "flex-start",
    gap: 10,
  },
  readyRowBorder: {
    borderBottomWidth: 1.5,
    borderColor: "#EAE6DE",
  },
  readyIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 1,
  },
  readyTextCol: {
    flex: 1,
  },
  readyItemTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#000000",
    marginBottom: 2,
  },
  readyItemDesc: {
    fontSize: 11.5,
    color: "#666158",
    lineHeight: 16,
  },
  quickTipCard: {
    width: "100%",
    backgroundColor: "#F5F0E8",
    borderWidth: 2,
    borderColor: "#000000",
    ...NEO_SHADOW_SM,
    borderRadius: 12,
    padding: 11,
    marginTop: 12,
  },
  quickTipHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 3,
  },
  quickTipBadgeText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
    letterSpacing: 0.5,
  },
  quickTipBody: {
    fontSize: 11.5,
    color: "#44403C",
    lineHeight: 16,
  },
  readyActionSection: {
    width: "100%",
    marginTop: 14,
    gap: 8,
    alignItems: "center",
  },
  startAppBtn: {
    width: "100%",
  },
});
