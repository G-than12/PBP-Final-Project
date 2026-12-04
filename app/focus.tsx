
import React, { useState, useMemo, useRef, useEffect, useLayoutEffect } from "react";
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
  useWindowDimensions,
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

const CONFETTI_SPECS = [
  { dx: -78, dy: -66, rot: "-24deg", color: "#F7CB54", size: 12, radius: 3 },
  { dx: 76, dy: -62, rot: "28deg", color: "#8FC9FF", size: 11, radius: 6 },
  { dx: -92, dy: 8, rot: "-14deg", color: "#A6E3D1", size: 10, radius: 2 },
  { dx: 92, dy: 12, rot: "20deg", color: "#FF8C79", size: 12, radius: 6 },
  { dx: -68, dy: 68, rot: "35deg", color: "#D0B7FF", size: 11, radius: 3 },
  { dx: 70, dy: 64, rot: "-32deg", color: "#F7CB54", size: 10, radius: 5 },
  { dx: -16, dy: -88, rot: "16deg", color: "#FF8C79", size: 9, radius: 4.5 },
  { dx: 24, dy: -84, rot: "-18deg", color: "#A6E3D1", size: 10, radius: 2 },
];

function FocusCompletionView({
  totalCount,
  newlyReviewedCount,
  onDone,
}: {
  totalCount: number;
  newlyReviewedCount: number;
  onDone: () => void;
}) {
  const badgeAnim = useRef(new Animated.Value(0)).current;
  const burstAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;
  const useNative = Platform.OS !== "web";

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    Animated.parallel([
      Animated.spring(badgeAnim, {
        toValue: 1,
        tension: 82,
        friction: 6,
        useNativeDriver: useNative,
      }),
      Animated.timing(burstAnim, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: useNative,
      }),
      Animated.sequence([
        Animated.delay(110),
        Animated.spring(contentAnim, {
          toValue: 1,
          tension: 76,
          friction: 9,
          useNativeDriver: useNative,
        }),
      ]),
    ]).start();
  }, [badgeAnim, burstAnim, contentAnim, useNative]);

  return (
    <SafeAreaView style={[styles.container, styles.center, { backgroundColor: "#141414" }]}>
      <View style={styles.celebrationBadgeHost}>
        {CONFETTI_SPECS.map((piece, idx) => (
          <Animated.View
            key={idx}
            pointerEvents="none"
            style={[
              styles.confettiPiece,
              {
                width: piece.size,
                height: piece.size,
                borderRadius: piece.radius,
                backgroundColor: piece.color,
                opacity: burstAnim.interpolate({
                  inputRange: [0, 0.15, 0.8, 1],
                  outputRange: [0, 1, 0.95, 0.25],
                }),
                transform: [
                  {
                    translateX: burstAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, piece.dx],
                    }),
                  },
                  {
                    translateY: burstAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, piece.dy],
                    }),
                  },
                  { rotate: piece.rot },
                  {
                    scale: burstAnim.interpolate({
                      inputRange: [0, 0.35, 1],
                      outputRange: [0.3, 1.15, 0.95],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}

        <Animated.View
          style={[
            styles.successCircle,
            {
              opacity: badgeAnim.interpolate({
                inputRange: [0, 0.3, 1],
                outputRange: [0, 1, 1],
              }),
              transform: [
                {
                  scale: badgeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.45, 1],
                  }),
                },
                {
                  rotate: badgeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["-14deg", "0deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <Check size={48} color="#FFFFFF" strokeWidth={3} />
        </Animated.View>
      </View>

      <Animated.View
        style={[
          styles.completedBodyWrap,
          {
            opacity: contentAnim,
            transform: [
              {
                translateY: contentAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [18, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={[styles.completedTitle, { color: "#FFFFFF" }]}>
          Keren, sudah beres semua!
        </Text>
        <Text style={[styles.completedSub, { color: "#A09D95" }]}>
          {totalCount} link selesai kamu rapikan di Mode Fokus.
        </Text>

        <View style={styles.completedStatsRow}>
          <View style={[styles.completedStatPill, { backgroundColor: "#F7CB54" }]}>
            <Text style={styles.completedStatPillText}>{totalCount} Ditinjau</Text>
          </View>
          {newlyReviewedCount > 0 ? (
            <View style={[styles.completedStatPill, { backgroundColor: "#A6E3D1" }]}>
              <Text style={styles.completedStatPillText}>
                +{newlyReviewedCount} Baru Beres
              </Text>
            </View>
          ) : null}
        </View>

        <NeoButton variant="yellow" size="lg" onPress={onDone}>
          Selesai
        </NeoButton>
      </Animated.View>
    </SafeAreaView>
  );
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

  const { width: windowWidth } = useWindowDimensions();
  const offscreenX = Math.max(420, Math.round(windowWidth * 1.1));
  const useNative = Platform.OS !== "web";

  const [currentIndex, setCurrentIndex] = useState(0);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);

  const panX = useRef(new Animated.Value(0)).current;
  const backRevealAnim = useRef(new Animated.Value(1)).current;
  const isAnimatingRef = useRef(false);
  const transitionDirRef = useRef<"init" | "next" | "prev">("init");
  const offscreenXRef = useRef(offscreenX);
  const currentIndexRef = useRef(0);
  const currentItemRef = useRef<(typeof queue)[number] | undefined>(undefined);
  offscreenXRef.current = offscreenX;
  currentIndexRef.current = currentIndex;
  currentItemRef.current = queue[currentIndex];

  useLayoutEffect(() => {
    panX.stopAnimation();
    backRevealAnim.stopAnimation();
    panX.setValue(0);
    isAnimatingRef.current = false;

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
  }, [currentIndex, panX, backRevealAnim, useNative]);

  useEffect(() => {
    transitionDirRef.current = "init";
  }, [currentIndex]);

  const triggerNext = (direction: -1 | 1 = -1, fromSwipe = false) => {
    const activeItem = currentItemRef.current;
    if (isAnimatingRef.current || !activeItem) return;
    isAnimatingRef.current = true;
    Haptics.selectionAsync();
    if (!activeItem.isReviewed) {
      toggleReviewed(activeItem.id);
      setReviewedIds((prev) => [...prev, activeItem.id]);
    }
    Animated.timing(panX, {
      toValue: direction * offscreenXRef.current,
      duration: fromSwipe ? 160 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(({ finished }) => {
      if (!finished) {
        isAnimatingRef.current = false;
        return;
      }
      transitionDirRef.current = "next";
      setCurrentIndex((i) => i + 1);
    });
  };

  const triggerPrev = (fromSwipe = false) => {
    if (isAnimatingRef.current || currentIndexRef.current <= 0) return;
    isAnimatingRef.current = true;
    Haptics.selectionAsync();
    Animated.timing(panX, {
      toValue: offscreenXRef.current,
      duration: fromSwipe ? 160 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(({ finished }) => {
      if (!finished) {
        isAnimatingRef.current = false;
        return;
      }
      transitionDirRef.current = "prev";
      setCurrentIndex((i) => Math.max(0, i - 1));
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
          triggerNext(-1, true);
        } else if (
          currentIndexRef.current > 0 &&
          (gesture.dx > 85 || gesture.vx > 0.55)
        ) {
          triggerPrev(true);
        } else {
          Animated.spring(panX, {
            toValue: 0,
            tension: 120,
            friction: 14,
            overshootClamping: true,
            useNativeDriver: Platform.OS !== "web",
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(panX, {
          toValue: 0,
          tension: 120,
          friction: 14,
          overshootClamping: true,
          useNativeDriver: Platform.OS !== "web",
        }).start();
      },
    })
  ).current;

  const nextPeekProgress = panX.interpolate({
    inputRange: [-240, 0, 240],
    outputRange: [1, 0, 0],
    extrapolate: "clamp",
  });

  const prevPeekProgress = panX.interpolate({
    inputRange: [-240, 0, 240],
    outputRange: [0, 0, 1],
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
      <FocusCompletionView
        totalCount={queue.length}
        newlyReviewedCount={reviewedIds.length}
        onDone={() => {
          Haptics.selectionAsync();
          if (reviewedIds.length > 0) {
            markLinksReviewed(reviewedIds);
          }
          safeBack(router, "/home");
        }}
      />
    );
  }

  const currentItem = queue[currentIndex];
  const prevItem = currentIndex > 0 ? queue[currentIndex - 1] : null;
  const nextItem = currentIndex < queue.length - 1 ? queue[currentIndex + 1] : null;
  const collection =
    collections.find((c) => c.id === currentItem.collectionId) || collections[0];
  const prevCollection = prevItem
    ? collections.find((c) => c.id === prevItem.collectionId) || collections[0]
    : null;
  const nextCollection = nextItem
    ? collections.find((c) => c.id === nextItem.collectionId) || collections[0]
    : null;
  const hasPrev = Boolean(prevItem && prevCollection);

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
            key={item.id}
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
    if (isAnimatingRef.current) return;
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
                opacity: Animated.multiply(
                  backRevealAnim,
                  panX.interpolate({
                    inputRange: [-240, 0, 18],
                    outputRange: hasPrev ? [1, 0.85, 0] : [1, 0.85, 0.85],
                    extrapolate: "clamp",
                  })
                ),
                transform: [
                  {
                    scale: nextPeekProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.94, 1],
                    }),
                  },
                  {
                    translateY: nextPeekProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 0],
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
            <View style={[styles.frontCard, styles.backCardSurface]}>
              {renderCardBody(nextItem, nextCollection)}
            </View>
          </Animated.View>
        ) : null}

        {/* Previous Card Peek (Rises smoothly when swiping/stepping back) */}
        {prevItem && prevCollection ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.stackedCardPrev,
              {
                opacity: panX.interpolate({
                  inputRange: [0, 16, 240],
                  outputRange: [0, 0.85, 1],
                  extrapolate: "clamp",
                }),
                transform: [
                  {
                    scale: prevPeekProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.94, 1],
                    }),
                  },
                  {
                    translateY: prevPeekProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 0],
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
            <View style={[styles.frontCard, styles.backCardSurface]}>
              {renderCardBody(prevItem, prevCollection)}
            </View>
          </Animated.View>
        ) : null}

        {/* Front Active Card matching Image 1 */}
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.frontCardAnimatedWrap,
            {
              opacity: panX.interpolate({
                inputRange: [-400, 0, 400],
                outputRange: [0.35, 1, 0.35],
                extrapolate: "clamp",
              }),
              transform: [
                { translateX: panX },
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
    textAlign: "center",
  },
  completedSub: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 16,
  },
  celebrationBadgeHost: {
    width: 140,
    height: 140,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    marginBottom: 8,
  },
  confettiPiece: {
    position: "absolute",
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  completedBodyWrap: {
    alignItems: "center",
    width: "100%",
  },
  completedStatsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 24,
  },
  completedStatPill: {
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  completedStatPillText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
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
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 0.9,
    shadowRadius: 0,
    elevation: 6,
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
  stackedCardPrev: {
    position: "absolute",
    left: 22,
    right: 22,
    zIndex: 2,
  },
  frontCardAnimatedWrap: {
    width: "100%",
    zIndex: 3,
    elevation: 8,
  },
  backCardSurface: {
    zIndex: 1,
    shadowOpacity: 0.2,
    elevation: 0,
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
