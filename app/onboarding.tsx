import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  Animated,
  PanResponder,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import {
  THEME_LIGHT,
  THEME_DARK,
  NEO_SHADOW_SM,
} from "../src/constants/theme";
import { NeoButton } from "../src/components/ui/NeoButton";
import {
  requestNotificationPermission,
  sendImmediateTestNotification,
} from "../src/utils/notificationManager";
import {
  OnboardingHeader,
  OnboardingPaginationDots,
} from "../src/components/onboarding/OnboardingChrome";
import { OnboardingDemoStep } from "../src/components/onboarding/OnboardingDemoStep";
import { OnboardingFocusStep } from "../src/components/onboarding/OnboardingFocusStep";
import { OnboardingReadyStep } from "../src/components/onboarding/OnboardingReadyStep";
import {
  OnboardingSlideArt,
  OnboardingArtType,
} from "../src/components/onboarding/OnboardingSlideArt";

interface RegularSlideConfig {
  title: string;
  highlight?: string;
  sub: string;
  cta: string;
  art: OnboardingArtType;
}

const SLIDES: Record<number, RegularSlideConfig> = {
  0: {
    title: "Disimpan, tapi jarang dibuka?",
    sub: 'Link menumpuk di mana-mana, screenshot tenggelam di galeri, dan tab browser dibiarkan terbuka untuk "nanti".',
    cta: "Ada cara yang lebih rapi",
    art: "unopened",
  },
  1: {
    title: "Kamu menyimpannya.",
    highlight: "Lalu hilang.",
    sub: "Saat benar-benar butuh referensinya, kamu lupa dulu menyimpannya di aplikasi mana.",
    cta: "Sering mengalaminya",
    art: "scattered",
  },
  2: {
    title: "Kenalkan, SimpanIn.",
    sub: "Satu rumah untuk semua tautan pentingmu. Simpan sekali, temukan lagi dalam hitungan detik.",
    cta: "Lihat cara kerjanya",
    art: "meet",
  },
  4: {
    title: "Semudah itu. Langsung tersimpan.",
    sub: "Judul, foto sampul, dan sumber link langsung tersimpan rapi ke folder pilihanmu.",
    cta: "Lanjut ke fitur berikutnya",
    art: "preview",
  },
  6: {
    title: "Ingin diingatkan secara berkala?",
    sub: "Dapatkan pengingat ringan sesekali agar tautan yang kamu simpan benar-benar sempat dibuka.",
    cta: "Nyalakan Pengingat",
    art: "notification",
  },
};

export default function OnboardingScreen() {
  const router = useRouter();
  const isOnboarded = useSimpanInStore((state) => state.isOnboarded);
  const setOnboarded = useSimpanInStore((state) => state.setOnboarded);
  const resetToCleanDatabase = useSimpanInStore(
    (state) => state.resetToCleanDatabase
  );
  const setNotificationsEnabled = useSimpanInStore(
    (state) => state.setNotificationsEnabled
  );
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const [step, setStep] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const slideAnim = useRef(new Animated.Value(1)).current;
  const ambientAnim = useRef(new Animated.Value(0)).current;
  const stepRef = useRef(0);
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

  const hasMountedStepRef = useRef(false);

  useLayoutEffect(() => {
    if (!hasMountedStepRef.current) {
      hasMountedStepRef.current = true;
      slideAnim.setValue(1);
      return;
    }
    if (step === 3) {
      slideAnim.setValue(1);
      return;
    }
    slideAnim.setValue(0);
    Animated.spring(slideAnim, {
      toValue: 1,
      tension: 82,
      friction: 10,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [step, slideAnim]);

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
    const target = Math.min(7, stepRef.current + 1);
    setSlideDir(1);
    setStep(target);
  };

  const prevStep = () => {
    Haptics.selectionAsync();
    const target = Math.max(0, stepRef.current - 1);
    setSlideDir(-1);
    setStep(target);
  };

  const skipToFinal = () => {
    Haptics.selectionAsync();
    setSlideDir(1);
    setStep(7);
  };

  const goToStep = (target: number) => {
    const clamped = Math.max(0, Math.min(7, target));
    if (clamped === stepRef.current) return;
    Haptics.selectionAsync();
    setSlideDir(clamped >= stepRef.current ? 1 : -1);
    setStep(clamped);
  };

  const slidePanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 18 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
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

  if (step === 3) {
    return (
      <OnboardingDemoStep
        step={step}
        isDark={isDark}
        animatedSlideStyle={animatedSlideStyle}
        onBack={prevStep}
        onSkip={skipToFinal}
        onNext={nextStep}
      />
    );
  }

  if (step === 5) {
    return (
      <OnboardingFocusStep
        step={step}
        isDark={isDark}
        animatedSlideStyle={animatedSlideStyle}
        onBack={prevStep}
        onSkip={skipToFinal}
        onNext={nextStep}
        onSelectStep={goToStep}
      />
    );
  }

  if (step === 7) {
    return (
      <OnboardingReadyStep
        step={step}
        isDark={isDark}
        animatedSlideStyle={animatedSlideStyle}
        onBack={prevStep}
        onSkip={skipToFinal}
        onFinish={finishOnboarding}
        onSelectStep={goToStep}
      />
    );
  }

  const slide = SLIDES[step] || SLIDES[0];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <OnboardingHeader
        step={step}
        showBack={step > 0}
        isDark={isDark}
        onBackPress={prevStep}
        onSkip={skipToFinal}
      />

      <ScrollView
        {...slidePanResponder.panHandlers}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.regularScrollContent}
      >
        <Animated.View style={[styles.regularAnimatedBody, animatedSlideStyle]}>
          <View style={styles.onboardCopy}>
            {step === 1 && slide.highlight ? (
              <View style={styles.titleWithHighlightRow}>
                <Text
                  style={[
                    styles.headlineTitle,
                    { color: theme.text, marginBottom: 4 },
                  ]}
                >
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

          <View style={styles.artSection}>
            <OnboardingSlideArt
              art={slide.art}
              isDark={isDark}
              ambientFloatY={ambientFloatY}
              ambientFloatAltY={ambientFloatAltY}
            />
          </View>
        </Animated.View>
      </ScrollView>

      <View style={styles.onboardBottom}>
        {step === 6 && (
          <NeoButton variant="secondary" size="lg" onPress={nextStep}>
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
                      await sendImmediateTestNotification(0);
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

        <OnboardingPaginationDots
          currentStep={step}
          onSelectStep={goToStep}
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
});
