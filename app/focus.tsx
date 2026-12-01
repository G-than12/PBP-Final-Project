import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Animated,
  PanResponder,
  Easing,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import * as Haptics from "expo-haptics";
import { X, Check, ExternalLink, ArrowLeft, ArrowRight } from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { PlatformLogo } from "../src/components/ui/PlatformLogo";
import { LinkThumbnail } from "../src/components/ui/LinkThumbnail";
import { NeoButton } from "../src/components/ui/NeoButton";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { safeBack } from "../src/utils/navigation";
import { resolveItemPlatform } from "../src/utils/metadataParser";

function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildFocusSessionIds<
  T extends { id: string; collectionId: string; createdAt?: number; deadline?: number | null; isReviewed: boolean }
>(items: T[], collectionId?: string, dateKey?: string): string[] {
  let pool = [...items];
  if (collectionId) {
    pool = pool.filter((i) => i.collectionId === collectionId);
  }
  if (dateKey) {
    pool = pool.filter(
      (i) =>
        (i.createdAt && toLocalDateKey(i.createdAt) === dateKey) ||
        (i.deadline && toLocalDateKey(i.deadline) === dateKey)
    );
  }
  const unreviewed = pool.filter((i) => !i.isReviewed);
  const chosen = unreviewed.length > 0 ? unreviewed : pool;
  return chosen.map((i) => i.id);
}

export default function FocusModeScreen() {
  const { collectionId, dateKey } = useLocalSearchParams<{
    collectionId?: string;
    dateKey?: string;
  }>();
  const router = useRouter();

  const items = useSimpanInStore((state) => state.items);
  const collections = useSimpanInStore((state) => state.collections);
  const toggleReviewed = useSimpanInStore((state) => state.toggleReviewed);
  const markLinksReviewed = useSimpanInStore((state) => state.markLinksReviewed);

  // Snapshot antrean sesi Mode Fokus sekali saat masuk (atau saat filter berubah)
  // agar menandai item sebagai ditinjau tidak memicu fallback ke seluruh koleksi di tengah sesi.
  const [sessionIds, setSessionIds] = useState<string[]>(() =>
    buildFocusSessionIds(items, collectionId, dateKey)
  );
  const prevFilterRef = useRef(`${collectionId ?? ""}::${dateKey ?? ""}`);

  useEffect(() => {
    const key = `${collectionId ?? ""}::${dateKey ?? ""}`;
    if (prevFilterRef.current !== key) {
      prevFilterRef.current = key;
      setSessionIds(buildFocusSessionIds(items, collectionId, dateKey));
      setCurrentIndex(0);
      setReviewedIds([]);
    }
  }, [collectionId, dateKey, items]);

  const queue = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return sessionIds
      .map((id) => byId.get(id))
      .filter((i): i is (typeof items)[number] => Boolean(i));
  }, [sessionIds, items]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);

  const panX = useRef(new Animated.Value(0)).current;
  const enterAnim = useRef(new Animated.Value(1)).current;
  const isAnimatingRef = useRef(false);
  const currentIndexRef = useRef(0);
  const currentItemRef = useRef<(typeof queue)[number] | undefined>(undefined);
  currentIndexRef.current = currentIndex;
  currentItemRef.current = queue[currentIndex];

  useEffect(() => {
    panX.setValue(0);
    enterAnim.setValue(0);
    Animated.spring(enterAnim, {
      toValue: 1,
      tension: 95,
      friction: 9,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [currentIndex, panX, enterAnim]);

  const triggerNext = (direction: -1 | 1 = -1) => {
    const activeItem = currentItemRef.current;
    if (isAnimatingRef.current || !activeItem) return;
    isAnimatingRef.current = true;
    Haptics.selectionAsync();
    if (!activeItem.isReviewed) {
      toggleReviewed(activeItem.id);
      setReviewedIds((prev) => [...prev, activeItem.id]);
    }
    Animated.timing(panX, {
      toValue: direction * 420,
      duration: 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(() => {
      setCurrentIndex((i) => i + 1);
      isAnimatingRef.current = false;
    });
  };

  const triggerPrev = () => {
    if (isAnimatingRef.current || currentIndexRef.current <= 0) return;
    isAnimatingRef.current = true;
    Haptics.selectionAsync();
    Animated.timing(panX, {
      toValue: 420,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(() => {
      setCurrentIndex((i) => Math.max(0, i - 1));
      isAnimatingRef.current = false;
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        !isAnimatingRef.current &&
        Math.abs(gesture.dx) > 8 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        if (currentIndexRef.current === 0 && gesture.dx > 0) {
          // Kartu pertama tidak punya kartu sebelumnya: beri efek tahan (rubber-band)
          panX.setValue(gesture.dx * 0.22);
          return;
        }
        panX.setValue(gesture.dx);
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -85 || gesture.vx < -0.55) {
          triggerNext(-1);
        } else if (
          currentIndexRef.current > 0 &&
          (gesture.dx > 85 || gesture.vx > 0.55)
        ) {
          triggerPrev();
        } else {
          Animated.spring(panX, {
            toValue: 0,
            tension: 110,
            friction: 8,
            useNativeDriver: Platform.OS !== "web",
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(panX, {
          toValue: 0,
          tension: 110,
          friction: 8,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      },
    })
  ).current;

  const dragProgress = panX.interpolate({
    inputRange: [-220, 0, 220],
    outputRange: [1, 0, 1],
    extrapolate: "clamp",
  });

  if (queue.length === 0) {
    return (
      <SafeAreaView style={[styles.container, styles.center, { backgroundColor: "#141414" }]}>
        <SimpanInMascot size={90} />
        <Text style={[styles.emptyTitle, { color: "#FFFFFF" }]}>Semua simpanan rapi!</Text>
        <Text style={[styles.emptySub, { color: "#A09D95" }]}>
          Semua link sudah ditinjau. Santai dulu!
        </Text>
        <NeoButton variant="yellow" size="lg" onPress={() => safeBack(router, "/home")}>
          Balik ke Beranda
        </NeoButton>
      </SafeAreaView>
    );
  }

  const isCompleted = currentIndex >= queue.length;

  if (isCompleted) {
    return (
      <SafeAreaView style={[styles.container, styles.center, { backgroundColor: "#141414" }]}>
        <View style={styles.successCircle}>
          <Check size={48} color="#FFFFFF" strokeWidth={3} />
        </View>
        <Text style={[styles.completedTitle, { color: "#FFFFFF" }]}>
          Keren, sudah beres semua!
        </Text>
        <Text style={[styles.completedSub, { color: "#A09D95" }]}>
          {queue.length} link selesai kamu rapikan di Mode Fokus.
        </Text>
        <NeoButton
          variant="yellow"
          size="lg"
          onPress={() => {
            Haptics.selectionAsync();
            if (reviewedIds.length > 0) {
              markLinksReviewed(reviewedIds);
            }
            safeBack(router, "/home");
          }}
        >
          Selesai
        </NeoButton>
      </SafeAreaView>
    );
  }

  const currentItem = queue[currentIndex];
  const nextItem = currentIndex < queue.length - 1 ? queue[currentIndex + 1] : null;
  const collection =
    collections.find((c) => c.id === currentItem.collectionId) || collections[0];
  const nextCollection = nextItem
    ? collections.find((c) => c.id === nextItem.collectionId) || collections[0]
    : null;

  const renderCardBody = (
    item: (typeof queue)[number],
    col: (typeof collections)[number]
  ) => {
    const itemAuthor = item.author || item.source || "SimpanIn";
    const itemCategory = col?.name || "Utama";
    return (
      <>
        <View style={styles.platformRow}>
          <PlatformLogo
            platform={resolveItemPlatform(item.source, item.url)}
            size={24}
          />
          <Text style={styles.platformName}>
            {resolveItemPlatform(item.source, item.url)}
          </Text>
        </View>

        <View style={styles.thumbnailContainer}>
          <LinkThumbnail
            image={item.image}
            tags={item.tags}
            symbolSize="md"
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.collectionPill}>
            <View
              style={[
                styles.collectionColorBox,
                { backgroundColor: col?.color || "#F7CB54" },
              ]}
            />
            <Text style={styles.collectionPillText}>{itemCategory}</Text>
          </View>
        </View>

        <View style={styles.cardContent}>
          <Text
            style={styles.cardTitle}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {item.title}
          </Text>

          <Text
            style={styles.cardSubtitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {`By ${itemAuthor} | ${itemCategory}`}
          </Text>
        </View>
      </>
    );
  };

  const handleOpenLink = async () => {
    Haptics.selectionAsync();
    try {
      let target = currentItem.url.trim();
      if (!target.startsWith("http://") && !target.startsWith("https://")) {
        target = "https://" + target;
      }
      const canOpen = await Linking.canOpenURL(target);
      if (canOpen) {
        await Linking.openURL(target);
      } else {
        Alert.alert("Error", "Tidak dapat membuka tautan: " + target);
      }
    } catch {
      Alert.alert("Error", "Gagal membuka tautan");
    }
  };

  const handleNext = () => triggerNext(-1);
  const handlePrev = () => triggerPrev();

  const handleCardPress = () => {
    Haptics.selectionAsync();
    // Navigates directly to Link Detail view matching Reference Image 2
    router.push(`/link/${currentItem.id}`);
  };

  const handleClose = () => {
    Haptics.selectionAsync();
    if (reviewedIds.length > 0) {
      markLinksReviewed(reviewedIds);
    }
    safeBack(router, "/home");
  };

  const currentNum = String(currentIndex + 1).padStart(2, "0");
  const totalNum = String(queue.length).padStart(2, "0");

  // Format subtitle matching reference: e.g. "By Alippp | Hotel & Wisata"
  const subtitleAuthor = currentItem.author || currentItem.source || "Alippp";
  const subtitleCategory = collection?.name || "Hotel & Wisata";
  const subtitleText = `By ${subtitleAuthor} | ${subtitleCategory}`;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerLabel}>
            {dateKey ? `FOKUS TANGGAL · ${dateKey}` : "SIMPANAN BARU"}
          </Text>
          <View style={styles.counterRow}>
            <Text style={styles.counterCurrent}>{currentNum}</Text>
            <Text style={styles.counterTotal}> / {totalNum}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.closeBtn}
          onPress={handleClose}
          accessibilityLabel="Tutup Mode Fokus"
        >
          <X size={20} color="#FFFFFF" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      {/* Progress Bars matching reference (Active: Yellow, Inactive: Dark Grey) */}
      <View style={styles.progressRow}>
        {queue.map((_, idx) => (
          <View
            key={idx}
            style={[
              styles.progressBar,
              idx <= currentIndex ? styles.progressBarActive : styles.progressBarInactive,
            ]}
          />
        ))}
      </View>

      {/* Center Stack Card Section */}
      <View style={styles.stackWrapper}>
        {/* Next Card Peek (Real next post card behind main card) */}
        {nextItem && nextCollection ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.stackedCardBack,
              {
                opacity: dragProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.85, 1],
                }),
                transform: [
                  {
                    scale: dragProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.94, 0.99],
                    }),
                  },
                  {
                    translateY: dragProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 2],
                    }),
                  },
                  {
                    rotate: dragProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["2deg", "0deg"],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.frontCard}>
              {renderCardBody(nextItem, nextCollection)}
            </View>
          </Animated.View>
        ) : null}

        {/* Front Active Card matching Image 1 */}
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.frontCardAnimatedWrap,
            {
              opacity: Animated.multiply(
                enterAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.8, 1],
                }),
                panX.interpolate({
                  inputRange: [-360, 0, 360],
                  outputRange: [0.45, 1, 0.45],
                  extrapolate: "clamp",
                })
              ),
              transform: [
                { translateX: panX },
                {
                  translateY: enterAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [14, 0],
                  }),
                },
                {
                  scale: enterAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.95, 1],
                  }),
                },
                {
                  rotate: panX.interpolate({
                    inputRange: [-240, 0, 240],
                    outputRange: ["-9deg", "0deg", "9deg"],
                    extrapolate: "clamp",
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={handleCardPress}
            style={styles.frontCard}
          >
            {renderCardBody(currentItem, collection)}
          </TouchableOpacity>
        </Animated.View>
      </View>

      {/* Bottom Controls matching reference */}
      <View style={styles.bottomControls}>
        {/* Left Arrow Button */}
        <TouchableOpacity
          style={[
            styles.arrowBtn,
            currentIndex === 0 && styles.arrowBtnDisabled,
          ]}
          onPress={handlePrev}
          disabled={currentIndex === 0}
          accessibilityLabel="Sebelumnya"
        >
          <ArrowLeft
            size={22}
            color={currentIndex === 0 ? "#55524B" : "#FFFFFF"}
            strokeWidth={2.5}
          />
        </TouchableOpacity>

        {/* Center Yellow "Buka link ↗" Button */}
        <TouchableOpacity
          style={styles.openLinkBtn}
          onPress={handleOpenLink}
          activeOpacity={0.85}
          accessibilityLabel="Buka tautan"
        >
          <Text style={styles.openLinkText}>Buka link</Text>
          <ExternalLink size={18} color="#000000" strokeWidth={3} />
        </TouchableOpacity>

        {/* Right Arrow Button */}
        <TouchableOpacity
          style={styles.arrowBtn}
          onPress={handleNext}
          accessibilityLabel="Berikutnya"
        >
          <ArrowRight size={22} color="#FFFFFF" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#121212",
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "900",
    marginTop: 18,
  },
  emptySub: {
    fontSize: 14,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
    marginBottom: 24,
  },
  completedTitle: {
    fontSize: 24,
    fontWeight: "900",
    marginBottom: 8,
  },
  completedSub: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  successCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#10B981",
    borderWidth: 2.5,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 14,
  },
  headerLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
    color: "#8E8B85",
    marginBottom: 2,
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  counterCurrent: {
    fontSize: 26,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  counterTotal: {
    fontSize: 18,
    fontWeight: "800",
    color: "#6E6B65",
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#222220",
    borderWidth: 1.5,
    borderColor: "#3A3834",
    justifyContent: "center",
    alignItems: "center",
  },
  progressRow: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 22,
    marginBottom: 16,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  progressBarActive: {
    backgroundColor: "#F7CB54",
  },
  progressBarInactive: {
    backgroundColor: "#2E2C28",
  },
  stackWrapper: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 22,
    position: "relative",
  },
  stackedCardBack: {
    position: "absolute",
    left: 22,
    right: 22,
    zIndex: 1,
  },
  frontCardAnimatedWrap: {
    width: "100%",
    zIndex: 2,
  },
  frontCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#000000",
    padding: 16,
    zIndex: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  platformRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  platformName: {
    fontSize: 16,
    fontWeight: "900",
    color: "#000000",
  },
  thumbnailContainer: {
    height: 250,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#000000",
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#E5E1D8",
  },
  collectionPill: {
    position: "absolute",
    bottom: 12,
    left: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#000000",
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 1,
    elevation: 2,
  },
  collectionColorBox: {
    width: 11,
    height: 11,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  collectionPillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#000000",
  },
  cardContent: {
    marginTop: 14,
    paddingHorizontal: 2,
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: "900",
    lineHeight: 25,
    color: "#000000",
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#666158",
    marginTop: 6,
  },
  bottomControls: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 22,
    gap: 12,
  },
  arrowBtn: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#222220",
    borderWidth: 1.5,
    borderColor: "#3A3834",
    justifyContent: "center",
    alignItems: "center",
  },
  arrowBtnDisabled: {
    opacity: 0.4,
  },
  openLinkBtn: {
    flex: 1,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  openLinkText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#000000",
  },
});
