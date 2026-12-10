import React, { useState, useRef, useLayoutEffect } from "react";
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
  type ViewStyle,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Check, RotateCcw } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM, NEO_SHADOW_LG } from "../../constants/theme";
import { NeoButton } from "../ui/NeoButton";
import { PlatformLogo } from "../ui/PlatformLogo";
import {
  OnboardingHeader,
  OnboardingPaginationDots,
  type OnboardingSlideAnimatedStyle,
} from "./OnboardingChrome";

const ONBOARDING_RECIPE_IMG = require("../../../assets/onboarding-recipe.jpg");
const ONBOARDING_READING_NOOK_IMG = require("../../../assets/onboarding-reading-nook.jpg");
const ONBOARDING_KYOTO_IMG = require("../../../assets/onboarding-kyoto.jpg");

const FOCUS_ITEMS = [
  {
    source: "Instagram",
    collection: "Resep",
    title: "Resep makan malam kilat",
    desc: "5 bahan sayur, 1 wajan, siap dalam 15 menit tanpa cucian menumpuk.",
    image: ONBOARDING_RECIPE_IMG,
    tag: "#masakan",
  },
  {
    source: "Pinterest",
    collection: "Ide rumah",
    title: "Ide sudut baca minimalis di kamar",
    desc: "Kursi kayu hangat, lampu berdiri, dan rak buku untuk sudut santai.",
    image: ONBOARDING_READING_NOOK_IMG,
    tag: "#interior",
  },
  {
    source: "YouTube",
    collection: "Liburan",
    title: "Rute jalan pagi di Kyoto sebelum ramai",
    desc: "Susuri lorong batu Ninenzaka dan Higashiyama mulai pukul 07.00 pagi.",
    image: ONBOARDING_KYOTO_IMG,
    tag: "#jepang",
  },
];

interface OnboardingFocusStepProps {
  step: number;
  isDark: boolean;
  animatedSlideStyle: OnboardingSlideAnimatedStyle;
  onBack: () => void;
  onSkip: () => void;
  onNext: () => void;
  onSelectStep: (step: number) => void;
}

export function OnboardingFocusStep({
  step,
  isDark,
  animatedSlideStyle,
  onBack,
  onSkip,
  onNext,
  onSelectStep,
}: OnboardingFocusStepProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const useNative = Platform.OS !== "web";
  const { width: windowWidth } = useWindowDimensions();
  const offscreenX = Math.max(420, Math.round(windowWidth * 1.15));

  const [focusCard, setFocusCard] = useState(0);
  const focusPanX = useRef(new Animated.Value(0)).current;
  const backRevealAnim = useRef(new Animated.Value(1)).current;
  const doneAnim = useRef(new Animated.Value(0)).current;
  const isFocusAnimatingRef = useRef(false);
  const didDragRef = useRef(false);
  const transitionDirRef = useRef<"init" | "next" | "prev">("init");
  const focusCardRef = useRef(0);
  const offscreenXRef = useRef(offscreenX);
  focusCardRef.current = focusCard;
  offscreenXRef.current = offscreenX;

  useLayoutEffect(() => {
    focusPanX.stopAnimation();
    backRevealAnim.stopAnimation();
    focusPanX.setValue(0);
    isFocusAnimatingRef.current = false;
    didDragRef.current = false;

    if (focusCard >= FOCUS_ITEMS.length) {
      doneAnim.setValue(0);
      Animated.spring(doneAnim, {
        toValue: 1,
        tension: 82,
        friction: 9,
        useNativeDriver: useNative,
      }).start();
      return;
    }

    if (transitionDirRef.current === "next" || transitionDirRef.current === "prev") {
      backRevealAnim.setValue(0);
      Animated.timing(backRevealAnim, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }).start();
    } else {
      backRevealAnim.setValue(1);
    }
    transitionDirRef.current = "init";
  }, [focusCard, focusPanX, backRevealAnim, doneAnim, useNative]);

  const advanceFocusCard = (direction: -1 | 1 = -1, fromSwipe = false) => {
    if (isFocusAnimatingRef.current || focusCardRef.current >= FOCUS_ITEMS.length) return;
    isFocusAnimatingRef.current = true;
    Haptics.selectionAsync();
    Animated.timing(focusPanX, {
      toValue: direction * offscreenXRef.current,
      duration: fromSwipe ? 165 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: useNative,
    }).start(({ finished }) => {
      if (!finished) {
        isFocusAnimatingRef.current = false;
        return;
      }
      transitionDirRef.current = "next";
      setFocusCard((c) => c + 1);
    });
  };

  const retreatFocusCard = (fromSwipe = false) => {
    if (isFocusAnimatingRef.current || focusCardRef.current <= 0) return;
    isFocusAnimatingRef.current = true;
    Haptics.selectionAsync();
    Animated.timing(focusPanX, {
      toValue: offscreenXRef.current,
      duration: fromSwipe ? 165 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: useNative,
    }).start(({ finished }) => {
      if (!finished) {
        isFocusAnimatingRef.current = false;
        return;
      }
      transitionDirRef.current = "prev";
      setFocusCard((c) => Math.max(0, c - 1));
    });
  };

  const focusPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        !isFocusAnimatingRef.current &&
        Math.abs(gesture.dx) > 6 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        didDragRef.current = false;
      },
      onPanResponderMove: (_, gesture) => {
        if (Math.abs(gesture.dx) > 5) {
          didDragRef.current = true;
        }
        if (focusCardRef.current === 0 && gesture.dx > 0) {
          focusPanX.setValue(gesture.dx * 0.22);
          return;
        }
        focusPanX.setValue(gesture.dx);
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -78 || gesture.vx < -0.5) {
          advanceFocusCard(-1, true);
        } else if (
          focusCardRef.current > 0 &&
          (gesture.dx > 78 || gesture.vx > 0.5)
        ) {
          retreatFocusCard(true);
        } else {
          Animated.spring(focusPanX, {
            toValue: 0,
            tension: 120,
            friction: 14,
            overshootClamping: true,
            useNativeDriver: useNative,
          }).start(() => {
            didDragRef.current = false;
          });
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(focusPanX, {
          toValue: 0,
          tension: 120,
          friction: 14,
          overshootClamping: true,
          useNativeDriver: useNative,
        }).start(() => {
          didDragRef.current = false;
        });
      },
    })
  ).current;

  const nextPeekProgress = focusPanX.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: [1, 0, 0],
    extrapolate: "clamp",
  });

  const prevPeekProgress = focusPanX.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: [0, 0, 1],
    extrapolate: "clamp",
  });

  const isFocusDone = focusCard >= FOCUS_ITEMS.length;
  const item = !isFocusDone ? FOCUS_ITEMS[focusCard] : null;
  const prevFocusItem =
    !isFocusDone && focusCard > 0 ? FOCUS_ITEMS[focusCard - 1] : null;
  const nextFocusItem =
    !isFocusDone && focusCard < FOCUS_ITEMS.length - 1
      ? FOCUS_ITEMS[focusCard + 1]
      : null;
  const hasPrev = Boolean(prevFocusItem);

  const renderFocusCardBody = (cardItem: (typeof FOCUS_ITEMS)[number]) => (
    <>
      <View
        style={[
          styles.focusVisualBox,
          { borderColor: isDark ? "#3F3C38" : "#000000" },
        ]}
      >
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
        <View
          style={[
            styles.focusCollectionBadge,
            { borderColor: isDark ? "#7A6830" : "#000000" },
          ]}
        >
          <Text style={styles.focusCollectionText}>{cardItem.collection}</Text>
        </View>
      </View>

      <Text style={[styles.focusCardTitle, { color: theme.text }]} numberOfLines={2}>
        {cardItem.title}
      </Text>
      <Text
        style={[styles.focusCardDesc, { color: theme.textMuted }]}
        numberOfLines={2}
      >
        {cardItem.desc}
      </Text>

      {cardItem.tag && (
        <View
          style={[
            styles.focusTagBadge,
            { backgroundColor: isDark ? "#2E2B28" : "#F3EFE7" },
          ]}
        >
          <Text style={[styles.focusTagText, { color: theme.text }]}>
            {cardItem.tag}
          </Text>
        </View>
      )}
    </>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <OnboardingHeader
        step={step}
        isDark={isDark}
        onBackPress={onBack}
        onSkip={onSkip}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.regularScrollContent}
      >
        <Animated.View style={[styles.regularAnimatedBody, animatedSlideStyle]}>
          <View style={styles.onboardCopy}>
            <Text style={[styles.headlineTitle, { color: theme.text }]}>
              Fokus satu per satu.
            </Text>
            <Text style={[styles.headlineSub, { color: theme.textSecondary }]}>
              Buka yang penting, rapikan sisanya.
            </Text>
          </View>

          <View style={styles.focusStageSection}>
            {isFocusDone ? (
              <Animated.View
                style={[
                  styles.focusDoneCard,
                  {
                    backgroundColor: theme.card,
                    borderColor: isDark ? "#4A4640" : "#000000",
                    opacity: doneAnim,
                    transform: [
                      {
                        scale: doneAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.88, 1],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={styles.focusDoneCircle}>
                  <Check size={34} color="#000000" strokeWidth={3.5} />
                </View>
                <Text style={[styles.focusDoneTitle, { color: theme.text }]}>
                  Semua kartu ditinjau
                </Text>
                <TouchableOpacity
                  style={styles.focusReplayLink}
                  onPress={() => {
                    Haptics.selectionAsync();
                    transitionDirRef.current = "init";
                    setFocusCard(0);
                  }}
                >
                  <RotateCcw size={14} color={theme.textMuted} />
                  <Text style={[styles.focusReplayText, { color: theme.textMuted }]}>
                    Ulangi
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            ) : (
              <>
                <View style={styles.focusProgressRow}>
                  <View style={styles.progressBars}>
                    {[0, 1, 2].map((i) => (
                      <View
                        key={i}
                        style={[
                          styles.progressBarSeg,
                          {
                            backgroundColor: isDark ? "#2E2B28" : "#E5DFD3",
                            borderColor: "transparent",
                          },
                          i <= focusCard && [
                            styles.progressBarSegDone,
                            { borderColor: isDark ? "#7A6830" : "#000000" },
                          ],
                        ]}
                      />
                    ))}
                  </View>
                  <View
                    style={[
                      styles.focusCountPill,
                      {
                        backgroundColor: isDark ? "#2A2724" : "#FFFFFF",
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                  >
                    <Text style={[styles.focusCountText, { color: theme.text }]}>
                      {focusCard + 1}/3
                    </Text>
                  </View>
                </View>

                <View style={styles.focusDeckWrapper}>
                  {nextFocusItem && (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.focusStackedBack,
                        {
                          opacity: Animated.multiply(
                            backRevealAnim,
                            focusPanX.interpolate({
                              inputRange: [-220, 0, 18],
                              outputRange: hasPrev ? [1, 0.88, 0] : [1, 0.88, 0.88],
                              extrapolate: "clamp",
                            })
                          ),
                          transform: [
                            {
                              scale: nextPeekProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.95, 1],
                              }),
                            },
                            {
                              translateY: nextPeekProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [10, 0],
                              }),
                            },
                            {
                              rotate: nextPeekProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: ["2deg", "0deg"],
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
                            backgroundColor: theme.card,
                            borderColor: isDark ? "#4A4640" : "#000000",
                          },
                        ]}
                      >
                        {renderFocusCardBody(nextFocusItem)}
                      </View>
                    </Animated.View>
                  )}

                  {prevFocusItem && (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.focusStackedBack,
                        {
                          opacity: focusPanX.interpolate({
                            inputRange: [0, 16, 220],
                            outputRange: [0, 0.88, 1],
                            extrapolate: "clamp",
                          }),
                          transform: [
                            {
                              scale: prevPeekProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.95, 1],
                              }),
                            },
                            {
                              translateY: prevPeekProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [10, 0],
                              }),
                            },
                            {
                              rotate: prevPeekProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: ["-2deg", "0deg"],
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
                            backgroundColor: theme.card,
                            borderColor: isDark ? "#4A4640" : "#000000",
                          },
                        ]}
                      >
                        {renderFocusCardBody(prevFocusItem)}
                      </View>
                    </Animated.View>
                  )}

                  {item && (
                    <Animated.View
                      {...focusPanResponder.panHandlers}
                      style={{
                        width: "100%",
                        zIndex: 2,
                        opacity: focusPanX.interpolate({
                          inputRange: [-380, 0, 380],
                          outputRange: [0.4, 1, 0.4],
                          extrapolate: "clamp",
                        }),
                        transform: [
                          { translateX: focusPanX },
                          {
                            rotate: focusPanX.interpolate({
                              inputRange: [-220, 0, 220],
                              outputRange: ["-8deg", "0deg", "8deg"],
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
                            backgroundColor: theme.card,
                            borderColor: isDark ? "#4A4640" : "#000000",
                          },
                        ]}
                        activeOpacity={0.94}
                        onPress={() => {
                          if (!didDragRef.current) {
                            advanceFocusCard(-1, false);
                          }
                        }}
                      >
                        {renderFocusCardBody(item)}
                      </TouchableOpacity>
                    </Animated.View>
                  )}
                </View>
              </>
            )}
          </View>
        </Animated.View>
      </ScrollView>

      <View style={styles.onboardBottom}>
        <NeoButton
          variant="primary"
          size="lg"
          onPress={() => (isFocusDone ? onNext() : advanceFocusCard(-1))}
        >
          {isFocusDone
            ? "Lanjutkan"
            : focusCard === FOCUS_ITEMS.length - 1
            ? "Selesai Meninjau"
            : "Kartu Berikutnya"}
        </NeoButton>

        <OnboardingPaginationDots
          currentStep={step}
          onSelectStep={onSelectStep}
          isDark={isDark}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  headlineSub: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "500",
    textAlign: "center",
    color: "#666158",
    maxWidth: 340,
  },
  onboardBottom: {
    paddingHorizontal: 22,
    paddingBottom: 20,
    paddingTop: 8,
    gap: 10,
    zIndex: 4,
  },
  focusStageSection: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 10,
    gap: 14,
  },
  focusProgressRow: {
    width: "100%",
    maxWidth: 324,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  progressBars: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
  },
  progressBarSeg: {
    flex: 1,
    height: 7,
    backgroundColor: "#E5DFD3",
    borderRadius: 999,
    borderWidth: 1.5,
  },
  progressBarSegDone: {
    backgroundColor: "#F7CB54",
  },
  focusCountPill: {
    minWidth: 42,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  focusCountText: {
    fontSize: 11,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  focusDeckWrapper: {
    position: "relative",
    width: "100%",
    maxWidth: 324,
    height: 346,
    justifyContent: "center",
    alignItems: "center",
    ...(Platform.OS === "web"
      ? ({ userSelect: "none", touchAction: "pan-y" } as unknown as ViewStyle)
      : {}),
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
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 18,
    padding: 14,
    height: 346,
    ...NEO_SHADOW_LG,
  },
  focusVisualBox: {
    height: 148,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#000000",
    overflow: "hidden",
    backgroundColor: "#22201E",
    marginBottom: 12,
  },
  focusVisualImage: {
    width: "100%",
    height: "100%",
  },
  focusMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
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
    borderRadius: 6,
  },
  focusCollectionText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  focusCardTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "900",
    color: "#000000",
    marginBottom: 5,
  },
  focusCardDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#555555",
    marginBottom: 10,
  },
  focusTagBadge: {
    backgroundColor: "#F3EFE7",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  focusTagText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#000000",
  },
  focusDoneCard: {
    width: "100%",
    maxWidth: 300,
    borderWidth: 2,
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    ...NEO_SHADOW_LG,
    gap: 10,
  },
  focusDoneCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#A6E3D1",
    borderWidth: 2.5,
    borderColor: "#000000",
    ...NEO_SHADOW_SM,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  focusDoneTitle: {
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  focusReplayLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 2,
  },
  focusReplayText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
