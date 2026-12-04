import React from "react";
import { View, Text, StyleSheet, Animated, Image } from "react-native";
import { Check, Clock } from "lucide-react-native";
import {
  THEME_LIGHT,
  THEME_DARK,
  NEO_SHADOW_SM,
  NEO_SHADOW_LG,
} from "../../constants/theme";
import { SimpanInMascot } from "../ui/SimpanInMascot";
import { PlatformLogo } from "../ui/PlatformLogo";

const ONBOARDING_RECIPE_IMG = require("../../../assets/onboarding-recipe.jpg");
const ONBOARDING_READING_NOOK_IMG = require("../../../assets/onboarding-reading-nook.jpg");
const ONBOARDING_KYOTO_IMG = require("../../../assets/onboarding-kyoto.jpg");

const SCATTERED_PLATFORMS = [
  { name: "Instagram", platform: "instagram", posStyle: "f1" as const },
  { name: "TikTok", platform: "tiktok", posStyle: "f2" as const },
  { name: "X", platform: "x", posStyle: "f3" as const },
  { name: "Chrome", platform: "chrome", posStyle: "f4" as const },
  { name: "Threads", platform: "threads", posStyle: "f5" as const },
];

export type OnboardingArtType =
  | "unopened"
  | "scattered"
  | "meet"
  | "preview"
  | "notification";

interface OnboardingSlideArtProps {
  art: OnboardingArtType;
  isDark: boolean;
  ambientFloatY: Animated.AnimatedInterpolation<number>;
  ambientFloatAltY: Animated.AnimatedInterpolation<number>;
}

export function OnboardingSlideArt({
  art,
  isDark,
  ambientFloatY,
  ambientFloatAltY,
}: OnboardingSlideArtProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  if (art === "unopened") {
    return (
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
            <Text style={[styles.saveCardTimestamp, { color: theme.textMuted }]}>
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
    );
  }

  if (art === "scattered") {
    return (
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
              style={[styles.saveCardCategoryLabel, { color: theme.textMuted }]}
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
    );
  }

  if (art === "meet") {
    return (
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
              <Text style={[styles.foundCardCategory, { color: theme.textMuted }]}>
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
    );
  }

  if (art === "preview") {
    return (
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
                <Clock size={11} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.thumbTimeChipText}>15 mnt</Text>
              </View>
            </View>
            <View style={styles.previewSourceRow}>
              <PlatformLogo platform="instagram" size={15} />
              <Text style={[styles.previewSourceText, { color: theme.textMuted }]}>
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
              styles.previewMascotPos,
              {
                transform: [{ rotate: "8deg" }, { translateY: ambientFloatY }],
              },
            ]}
          >
            <SimpanInMascot size={62} />
          </Animated.View>
        </View>
      </View>
    );
  }

  return (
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
  );
}

const styles = StyleSheet.create({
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
    bottom: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.75)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  thumbTimeChipText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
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
  previewMascotPos: {
    position: "absolute",
    bottom: -22,
    right: -18,
    zIndex: 10,
  },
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
});
