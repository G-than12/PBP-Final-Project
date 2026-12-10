import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Platform,
  Animated,
  Dimensions,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import {
  Search,
  Settings,
  Folder,
  Plus,
  Clipboard as ClipboardIcon,
  Bell,
  ChevronDown,
  ArrowDownAZ,
  Clock,
  History,
} from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { SortOption } from "../src/types/models";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { extractFirstUrl, isFetchableUrl } from "../src/utils/metadataParser";
import { countUrgentDeadlines } from "../src/utils/deadlineNumberDetector";
import { dismissKeyboardSafe } from "../src/utils/keyboard";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import { ManilaFolderCard, type FolderLayoutRect } from "../src/components/ui/ManilaFolderCard";
import { NeoHeader, NeoHeaderIconButton } from "../src/components/ui/NeoHeader";
import { NeoDropdownMenuModal } from "../src/components/ui/NeoDropdownMenuModal";
import {
  QuickActionModalsHost,
  FolderActionTarget,
  ItemActionTarget,
} from "../src/components/shared/QuickActionModalsHost";
import {
  DetectedClipboardBanner,
  ClipboardPermissionBanner,
} from "../src/components/home/DetectedClipboardBanner";
import { HomeSpeedDialFab } from "../src/components/home/HomeSpeedDialFab";
import { SaveLinkSheet } from "../src/components/sheets/SaveLinkSheet";
import { CollectionFormSheet } from "../src/components/sheets/CollectionFormSheet";
import { useIncomingShare } from "../src/hooks/useIncomingShare";
import { useCollectionStats } from "../src/hooks/useCollectionStats";
import { notifyLinkSavedToast } from "../src/utils/feedbackActions";
import type { Collection } from "../src/types/models";

const keyExtractorById = (col: Collection) => col.id;

interface HomeFolderGridItemProps {
  collection: Collection;
  itemCount: number;
  subcollectionCount: number;
  freshCount: number;
  isMain: boolean;
  gridAnim: Animated.Value;
  onOpenCollection: (collection: Collection) => void;
  onLongPressCollection: (
    rect: FolderLayoutRect,
    collection: Collection,
    meta: {
      itemCount: number;
      subcollectionCount: number;
      freshCount: number;
      isMain: boolean;
    }
  ) => void;
}

const HomeFolderGridItem = React.memo(function HomeFolderGridItem({
  collection,
  itemCount,
  subcollectionCount,
  freshCount,
  isMain,
  gridAnim,
  onOpenCollection,
  onLongPressCollection,
}: HomeFolderGridItemProps) {
  const handleLongPress = useCallback(
    (rect: FolderLayoutRect, col: Collection) => {
      onLongPressCollection(rect, col, {
        itemCount,
        subcollectionCount,
        freshCount,
        isMain,
      });
    },
    [onLongPressCollection, itemCount, subcollectionCount, freshCount, isMain]
  );

  return (
    <Animated.View
      style={[
        styles.gridItem,
        {
          opacity: gridAnim,
          transform: [
            {
              translateY: gridAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [14, 0],
              }),
            },
            {
              scale: gridAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.97, 1],
              }),
            },
          ],
        },
      ]}
    >
      <ManilaFolderCard
        collection={collection}
        itemCount={itemCount}
        subcollectionCount={subcollectionCount}
        freshCount={freshCount}
        isMain={isMain}
        onPress={onOpenCollection}
        onLongPress={handleLongPress}
      />
    </Animated.View>
  );
});

export default function HomeScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const homeTitle = useSimpanInStore((state) => state.settings.homeTitle);
  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);
  const collectionStats = useCollectionStats();
  const sortOption = useSimpanInStore((state) => state.sortOption);
  const setSortOption = useSimpanInStore((state) => state.setSortOption);

  const addLink = useSimpanInStore((state) => state.addLink);
  const addCollection = useSimpanInStore((state) => state.addCollection);

  const [quickUrl, setQuickUrl] = useState("");

  // Count of urgent/overdue deadlines for Calendar bubble badge
  const urgentDeadlinesCount = useMemo(
    () => countUrgentDeadlines(items),
    [items]
  );

  const [showSaveSheet, setShowSaveSheet] = useState(false);
  const [saveInitialUrl, setSaveInitialUrl] = useState("");
  const [showCollectionSheet, setShowCollectionSheet] = useState(false);
  const [defaultColIdForSave, setDefaultColIdForSave] = useState<string | undefined>(undefined);
  const [isIncomingShare, setIsIncomingShare] = useState(false);
  const reopenSaveAfterCollectionRef = useRef(false);
  const sheetTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleSheetTransition = useCallback((fn: () => void) => {
    if (sheetTransitionTimerRef.current) {
      clearTimeout(sheetTransitionTimerRef.current);
    }
    sheetTransitionTimerRef.current = setTimeout(() => {
      sheetTransitionTimerRef.current = null;
      fn();
    }, 250);
  }, []);

  useEffect(() => {
    return () => {
      if (sheetTransitionTimerRef.current) {
        clearTimeout(sheetTransitionTimerRef.current);
      }
    };
  }, []);

  // System Share Target & Clipboard Auto-Detection
  const {
    detectedClipboard,
    clipboardStatus,
    dismissDetectedClipboard,
    dismissClipboardPrompt,
    markUrlProcessed,
    returnToPreviousApp,
    checkClipboardForUrl,
    requestClipboardCheck,
  } = useIncomingShare((share) => {
    // If incoming share is from native system SEND intent, auto-open SaveLinkSheet immediately
    if (share.source === "share_intent") {
      setSaveInitialUrl(share.url);
      setIsIncomingShare(true);
      setShowSaveSheet(true);
    }
  });

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        void checkClipboardForUrl();
      }, 240);
      return () => clearTimeout(timer);
    }, [checkClipboardForUrl])
  );

  // Quick Action Modal targets on folder / item long-press
  const [actionTarget, setActionTarget] = useState<FolderActionTarget | null>(null);
  const [itemActionTarget, setItemActionTarget] = useState<ItemActionTarget | null>(null);

  const unreviewedCount = collectionStats.unreviewedCount;

  const handleOpenCollection = useCallback(
    (col: Collection) => {
      dismissKeyboardSafe();
      router.push(`/collection/${col.id}`);
    },
    [router]
  );

  const handleLongPressCollection = useCallback(
    (
      rect: FolderLayoutRect,
      col: Collection,
      meta: {
        itemCount: number;
        subcollectionCount: number;
        freshCount: number;
        isMain: boolean;
      }
    ) => {
      setActionTarget({
        collection: col,
        itemCount: meta.itemCount,
        subcollectionCount: meta.subcollectionCount,
        freshCount: meta.freshCount,
        isMain: meta.isMain,
        rect,
      });
    },
    []
  );

  // Root collections sorted
  const sortedCollections = useMemo(() => {
    const roots = collections.filter((c) => !c.parentId);
    return roots.sort((a, b) => {
      if (sortOption === "title") {
        return a.name
          .trim()
          .localeCompare(b.name.trim(), "id", { sensitivity: "base", numeric: true });
      }
      if (sortOption === "oldest") return (a.createdAt || 0) - (b.createdAt || 0);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [collections, sortOption]);

  const sortButtonRef = useRef<React.ComponentRef<typeof View>>(null);
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [sortMenuPos, setSortMenuPos] = useState({ top: 220, right: 16 });
  const gridAnim = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    gridAnim.setValue(0);
    Animated.spring(gridAnim, {
      toValue: 1,
      tension: 80,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, [sortOption]);

  const openSortMenu = () => {
    Haptics.selectionAsync();
    if (sortButtonRef.current && sortButtonRef.current.measureInWindow) {
      sortButtonRef.current.measureInWindow((x: number, y: number, width: number, height: number) => {
        setSortMenuPos({
          top: y + height + 6,
          right: Math.max(16, Dimensions.get("window").width - (x + width)),
        });
        setSortMenuVisible(true);
      });
    } else {
      setSortMenuVisible(true);
    }
  };

  const handleQuickPaste = async () => {
    Haptics.selectionAsync();
    try {
      const text = await Clipboard.getStringAsync();
      const extracted = extractFirstUrl(text || "");
      if (extracted && /^https?:\/\//i.test(extracted) && isFetchableUrl(extracted)) {
        setQuickUrl(extracted);
      }
    } catch {
      // ignore
    }
  };

  const handleQuickSubmit = () => {
    Haptics.selectionAsync();
    const extracted = extractFirstUrl(quickUrl);
    setIsIncomingShare(false);
    if (extracted) {
      setSaveInitialUrl(extracted);
      setShowSaveSheet(true);
      setQuickUrl("");
    } else {
      setSaveInitialUrl("");
      setShowSaveSheet(true);
    }
  };

  const renderCollectionItem = useCallback(
    ({ item: col, index }: { item: Collection; index: number }) => {
      const count = collectionStats.counts[col.id] || 0;
      const subcount = collectionStats.subcounts[col.id] || 0;
      const fresh = collectionStats.freshCounts[col.id] || 0;
      const isMain = index === 0 && Boolean(col.isSystem || col.id === "inbox");

      return (
        <HomeFolderGridItem
          collection={col}
          itemCount={count}
          subcollectionCount={subcount}
          freshCount={fresh}
          isMain={isMain}
          gridAnim={gridAnim}
          onOpenCollection={handleOpenCollection}
          onLongPressCollection={handleLongPressCollection}
        />
      );
    },
    [collectionStats, gridAnim, handleOpenCollection, handleLongPressCollection]
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      <NeoHeader
        leftSlot={
          <NeoHeaderIconButton
            onPress={() => {
              dismissKeyboardSafe();
              router.push("/settings");
            }}
            accessibilityLabel="Pengaturan"
          >
            <Settings size={20} color={theme.text} />
          </NeoHeaderIconButton>
        }
        centerSlot={
          <View style={styles.wordmark}>
            <SimpanInMascot size={34} />
            <Text style={[styles.wordmarkText, { color: theme.text }]}>SimpanIn</Text>
          </View>
        }
        rightSlot={
          <View style={styles.headerRightBtns}>
            <NeoHeaderIconButton
              onPress={() => {
                dismissKeyboardSafe();
                setShowCollectionSheet(true);
              }}
              accessibilityLabel="Tambah Koleksi"
            >
              <Folder size={18} color={theme.text} />
              <View style={styles.plusMiniBadge}>
                <Text
                  style={[styles.plusMiniBadgeText, { color: theme.text }]}
                  maxFontSizeMultiplier={1.15}
                >
                  +
                </Text>
              </View>
            </NeoHeaderIconButton>

            <NeoHeaderIconButton
              onPress={() => {
                dismissKeyboardSafe();
                router.push("/search");
              }}
              accessibilityLabel="Cari simpanan dan koleksi"
            >
              <Search size={19} color={theme.text} />
            </NeoHeaderIconButton>
          </View>
        }
      />

      <FlatList
        data={sortedCollections}
        keyExtractor={keyExtractorById}
        numColumns={2}
        columnWrapperStyle={styles.folderGridRow}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS !== "web"}
        ListHeaderComponent={
          <>
            {/* Detected Incoming Link Banner (from Clipboard / Shared App) */}
            {detectedClipboard ? (
              <DetectedClipboardBanner
                detected={detectedClipboard}
                isDark={isDark}
                onDismiss={dismissDetectedClipboard}
                onSave={(url) => {
                  setSaveInitialUrl(url);
                  setIsIncomingShare(false);
                  setShowSaveSheet(true);
                }}
              />
            ) : clipboardStatus !== "idle" ? (
              <ClipboardPermissionBanner
                status={clipboardStatus}
                isDark={isDark}
                onDismiss={dismissClipboardPrompt}
                onEnable={() => {
                  void requestClipboardCheck();
                }}
              />
            ) : null}

            {/* Hero 2-Line Title */}
            <View style={styles.heroTitleBox}>
              <Text style={[styles.heroTitleText, { color: theme.text }]}>
                {homeTitle[0]}
              </Text>
              <Text style={[styles.heroTitleText, { color: theme.text }]}>
                {homeTitle[1]}
              </Text>
            </View>

            {/* Quick Save Bar */}
            <View
              style={[
                styles.quickSaveBar,
                {
                  backgroundColor: theme.surface,
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
            >
              <TouchableOpacity
                style={styles.quickSavePasteBtn}
                onPress={handleQuickPaste}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Tempel link dari papan klip"
              >
                <ClipboardIcon size={18} color={theme.textMuted} />
              </TouchableOpacity>

              <TextInput
                style={[styles.quickSaveInput, { color: theme.text }]}
                placeholder="Tempel link di sini..."
                placeholderTextColor={theme.textSecondary}
                value={quickUrl}
                onChangeText={setQuickUrl}
                onSubmitEditing={handleQuickSubmit}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <TouchableOpacity
                style={styles.quickSaveActionBtn}
                onPress={handleQuickSubmit}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Simpan Tautan"
              >
                <Plus size={20} color="#000000" strokeWidth={3} />
              </TouchableOpacity>
            </View>

            {/* Unreviewed Prompt Banner */}
            {unreviewedCount > 0 && (
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.reviewCard,
                  {
                    borderColor: isDark ? "#4A4640" : "#000000",
                    backgroundColor: isDark ? "#1C2E26" : "#EBFBF5",
                  },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push("/focus");
                }}
                accessibilityRole="button"
                accessibilityLabel={`Tinjau ${unreviewedCount} simpanan baru di Mode Fokus`}
              >
                <View style={styles.reviewIconSquare}>
                  <Bell size={18} color="#FFFFFF" strokeWidth={2.5} />
                </View>

                <View style={styles.reviewTextCol}>
                  <Text style={[styles.reviewHeadline, { color: theme.text }]}>
                    {unreviewedCount} simpanan baru menunggu
                  </Text>
                  <Text style={styles.reviewSubline}>Tinjau sekarang</Text>
                </View>

                <Text style={[styles.reviewArrow, { color: theme.text }]}>›</Text>
              </TouchableOpacity>
            )}

            {/* Koleksiku Section Header */}
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionHeading, { color: theme.text }]}>Koleksiku</Text>
              <View ref={sortButtonRef} collapsable={false}>
                <TouchableOpacity
                  style={[
                    styles.sortPill,
                    {
                      backgroundColor: sortMenuVisible ? "#F7CB54" : theme.surface,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  onPress={openSortMenu}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel="Urutkan koleksi"
                  accessibilityState={{ expanded: sortMenuVisible }}
                >
                  <Text
                    style={[styles.sortPillText, { color: theme.text }]}
                    maxFontSizeMultiplier={1.25}
                  >
                    {sortOption === "newest"
                      ? "Terbaru"
                      : sortOption === "oldest"
                      ? "Terlama"
                      : "Nama A–Z"}
                  </Text>
                  <ChevronDown size={13} color={theme.text} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            </View>
          </>
        }
        renderItem={renderCollectionItem}
      />

      {/* Speed Dial Floating Action Button */}
      <HomeSpeedDialFab
        isDark={isDark}
        urgentDeadlinesCount={urgentDeadlinesCount}
        onOpenCalendar={() => {
          dismissKeyboardSafe();
          router.push("/calendar");
        }}
        onOpenSaveLink={() => {
          dismissKeyboardSafe();
          setSaveInitialUrl("");
          setIsIncomingShare(false);
          setShowSaveSheet(true);
        }}
      />

      {/* Save Link Sheet */}
      <SaveLinkSheet
        visible={showSaveSheet}
        collections={collections}
        initialUrl={saveInitialUrl}
        defaultCollectionId={defaultColIdForSave}
        onClose={() => {
          reopenSaveAfterCollectionRef.current = false;
          setShowSaveSheet(false);
          setSaveInitialUrl("");
          setIsIncomingShare(false);
          setDefaultColIdForSave(undefined);
        }}
        onSave={(data) => {
          reopenSaveAfterCollectionRef.current = false;
          const shouldReturnToPreviousApp = isIncomingShare;
          const saved = addLink(data);
          setShowSaveSheet(false);
          markUrlProcessed(data.url);
          setSaveInitialUrl("");
          setDefaultColIdForSave(undefined);
          setIsIncomingShare(false);

          const colName = collections.find((c) => c.id === saved.collectionId)?.name;
          notifyLinkSavedToast(colName, () => router.push(`/link/${saved.id}`));

          if (shouldReturnToPreviousApp) {
            setTimeout(() => {
              returnToPreviousApp();
            }, 150);
          }
          return saved;
        }}
        onRequestCreateCollection={() => {
          reopenSaveAfterCollectionRef.current = true;
          setShowSaveSheet(false);
          scheduleSheetTransition(() => setShowCollectionSheet(true));
        }}
      />

      {/* Create / Edit Collection Sheet */}
      <CollectionFormSheet
        visible={showCollectionSheet}
        existingCollections={collections}
        onClose={() => {
          setShowCollectionSheet(false);
          if (reopenSaveAfterCollectionRef.current) {
            reopenSaveAfterCollectionRef.current = false;
            scheduleSheetTransition(() => setShowSaveSheet(true));
          }
        }}
        onSave={(data) => {
          const newCol = addCollection(data);
          setShowCollectionSheet(false);
          if (reopenSaveAfterCollectionRef.current) {
            reopenSaveAfterCollectionRef.current = false;
            setDefaultColIdForSave(newCol.id);
            scheduleSheetTransition(() => setShowSaveSheet(true));
          }
        }}
      />

      <QuickActionModalsHost
        folderActionTarget={actionTarget}
        onClearFolderAction={() => setActionTarget(null)}
        itemActionTarget={itemActionTarget}
        onClearItemAction={() => setItemActionTarget(null)}
      />

      {/* Neobrutalist Sort Dropdown Modal */}
      <NeoDropdownMenuModal
        visible={sortMenuVisible}
        title="URUTKAN KOLEKSI"
        selectedValue={sortOption}
        position={sortMenuPos}
        onSelect={setSortOption}
        onClose={() => setSortMenuVisible(false)}
        options={[
          {
            id: "newest",
            label: "Terbaru",
            desc: "Dibuat paling baru",
            icon: <Clock size={15} color="#000000" />,
          },
          {
            id: "oldest",
            label: "Terlama",
            desc: "Dibuat paling awal",
            icon: <History size={15} color="#000000" />,
          },
          {
            id: "title",
            label: "Nama A–Z",
            desc: "Urut abjad alfabet",
            icon: <ArrowDownAZ size={15} color="#000000" />,
          },
        ]}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  plusMiniBadge: {
    position: "absolute",
    top: 2,
    right: 3,
  },
  plusMiniBadgeText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  wordmark: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  wordmarkText: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  headerRightBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 96,
  },
  heroTitleBox: {
    marginTop: 10,
    marginBottom: 20,
  },
  heroTitleText: {
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1.6,
    lineHeight: 38,
  },
  quickSaveBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    marginBottom: 16,
  },
  quickSavePasteBtn: {
    width: 44,
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  quickSaveInput: {
    flex: 1,
    height: "100%",
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 6,
  },
  quickSaveActionBtn: {
    width: 52,
    height: "100%",
    backgroundColor: "#F7CB54",
    borderLeftWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  reviewCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 6,
    padding: 12,
    gap: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    marginBottom: 20,
  },
  reviewIconSquare: {
    width: 38,
    height: 38,
    backgroundColor: "#10B981",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  reviewTextCol: {
    flex: 1,
  },
  reviewHeadline: {
    fontSize: 13,
    fontWeight: "800",
  },
  reviewSubline: {
    fontSize: 11,
    fontWeight: "800",
    color: "#087E59",
    marginTop: 2,
  },
  reviewArrow: {
    fontSize: 24,
    fontWeight: "700",
    paddingRight: 4,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  pinnedTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sortPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: 108,
    gap: 5,
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  sortPillText: {
    fontSize: 11,
    fontWeight: "800",
    flex: 1,
    textAlign: "left",
  },
  folderGridRow: {
    justifyContent: "space-between",
  },
  gridItem: {
    width: "47.5%",
    marginBottom: 18,
  },
});
