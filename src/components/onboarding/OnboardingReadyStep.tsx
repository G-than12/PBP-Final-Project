import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Animated } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Share2,
  Folder,
  Sparkles,
  ShieldCheck,
  Lightbulb,
} from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../constants/theme";
import { SimpanInMascot } from "../ui/SimpanInMascot";
import { NeoButton } from "../ui/NeoButton";
import {
  OnboardingHeader,
  OnboardingPaginationDots,
  type OnboardingSlideAnimatedStyle,
} from "./OnboardingChrome";

interface OnboardingReadyStepProps {
  step: number;
  isDark: boolean;
  animatedSlideStyle: OnboardingSlideAnimatedStyle;
  onBack: () => void;
  onSkip: () => void;
  onFinish: () => void;
  onSelectStep: (step: number) => void;
}

export function OnboardingReadyStep({
  step,
  isDark,
  animatedSlideStyle,
  onBack,
  onSkip,
  onFinish,
  onSelectStep,
}: OnboardingReadyStepProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const [isProcessing, setIsProcessing] = useState(false);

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
      title: "Mode Fokus",
      desc: "Tinjau link satu per satu agar konten dan inspirasi penting tidak sekadar menumpuk.",
    },
    {
      icon: <ShieldCheck size={20} color="#000000" strokeWidth={2.4} />,
      bg: "#B5D5F5",
      title: "Tersimpan Aman di Perangkat",
      desc: "Data tersimpan langsung di perangkatmu, bebas pelacak, dan siap dicadangkan atau disinkronkan.",
    },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <OnboardingHeader
        step={step}
        showSkip={false}
        isDark={isDark}
        onBackPress={onBack}
        onSkip={onSkip}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.readyScrollContent}
      >
        <Animated.View style={[styles.readyCenter, animatedSlideStyle]}>
          <SimpanInMascot size={60} />
          <Text style={[styles.readyTitle, { color: theme.text }]}>
            Semua siap!
          </Text>
          <Text style={[styles.readySub, { color: theme.textSecondary }]}>
            Satu tempat terpusat untuk semua link, artikel, dan inspirasi pentingmu. Selamat tinggal tumpukan tab dan screenshot.
          </Text>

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

        <View style={styles.readyActionSection}>
          <NeoButton
            variant="yellow"
            size="lg"
            style={styles.startAppBtn}
            onPress={() => {
              setIsProcessing(true);
              setTimeout(() => {
                onFinish();
              }, 300);
            }}
          >
            {isProcessing ? "Menyiapkan SimpanIn..." : "Mulai Gunakan SimpanIn"}
          </NeoButton>

          <View style={styles.dotsCenterWrap}>
            <OnboardingPaginationDots
              currentStep={step}
              onSelectStep={onSelectStep}
              isDark={isDark}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
    alignItems: "stretch",
  },
  dotsCenterWrap: {
    alignItems: "center",
  },
  startAppBtn: {
    width: "100%",
  },
});
