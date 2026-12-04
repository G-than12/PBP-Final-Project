import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Dimensions,
  Animated,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ChevronLeft,
  Search,
  MoreHorizontal,
  Plus,
  X,
  ChevronDown,
  Clock,
  History,
  ArrowDownAZ,
  LayoutGrid,
  List,
  CheckSquare,
  CheckCheck,
  FolderInput,
  Tag,
  Trash2,
} from "lucide-react-native";
import * as Linking from "expo-linking";
import * as Sharing from "expo-sharing";
import * as Clipboard from "expo-clipboard";
import { Platform } from "react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { Collection, SavedItem, SortOption } from "../../src/types/models";
import { THEME_LIGHT, THEME_DARK } from "../../src/constants/theme";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
import { AppIcon } from "../../src/components/ui/AppIcon";
import { FigmaItemCard } from "../../src/components/ui/FigmaItemCard";
import { ManilaFolderCard } from "../../src/components/ui/ManilaFolderCard";
import { FolderQuickActionModal, FolderActionTarget } from "../../src/components/ui/FolderQuickActionModal";
import { ItemQuickActionModal, ItemActionTarget } from "../../src/components/ui/ItemQuickActionModal";
import { NeoConfirmModal } from "../../src/components/ui/NeoConfirmModal";
import { NeoDropdownMenuModal } from "../../src/components/ui/NeoDropdownMenuModal";
import { CollectionEmptyState } from "../../src/components/collection/CollectionEmptyState";
import { CollectionMenuSheet } from "../../src/components/collection/CollectionMenuSheet";
import { SaveLinkSheet } from "../../src/components/sheets/SaveLinkSheet";
import { CollectionFormSheet } from "../../src/components/sheets/CollectionFormSheet";
import { ShareCollectionSheet } from "../../src/components/sheets/ShareCollectionSheet";
import { ShareGuideModal } from "../../src/components/sheets/ShareGuideModal";
import { MoveCollectionSheet } from "../../src/components/sheets/MoveCollectionSheet";
import { TagManagerSheet } from "../../src/components/sheets/TagManagerSheet";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import { useModalTransition } from "../../src/components/ui/useModalTransition";
import { safeBack } from "../../src/utils/navigation";
import { showNeoToast } from "../../src/store/useToastStore";
import {
  notifyLinkCopiedToast,
  notifyLinkSavedToast,
  notifyTogglePinToast,
  performDeleteCollectionWithUndo,
  performDeleteLinkWithUndo,
  performDeleteLinksWithUndo,
} from "../../src/utils/feedbackActions";

export default function CollectionScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const insets = useSafeAreaInsets();

  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);
  const updateCollection = useSimpanInStore((state) => state.updateCollection);
  const addCollection = useSimpanInStore((state) => state.addCollection);
  const addLink = useSimpanInStore((state) => state.addLink);
  const togglePin = useSimpanInStore((state) => state.togglePin);
  const moveLinks = useSimpanInStore((state) => state.moveLinks);
  const markLinksReviewed = useSimpanInStore((state) => state.markLinksReviewed);
  const addTagToLinks = useSimpanInStore((state) => state.addTagToLinks);
  const removeTagFromLinks = useSimpanInStore(
    (state) => state.removeTagFromLinks
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "unreviewed" | "pinned" | "deadline">("all");
  const [layoutMode, setLayoutMode] = useState<"grid" | "horizontal">("grid");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchMoveSheet, setShowBatchMoveSheet] = useState(false);
  const [showBatchTagSheet, setShowBatchTagSheet] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const [showSaveSheet, setShowSaveSheet] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [showEditSheet, setShowEditSheet] = useState(false);
  const [showSubSheet, setShowSubSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Sorting dropdown state
  const [sortOption, setSortOption] = useState<SortOption>("newest");
  const listAnim = useRef(new Animated.Value(0)).current;
  const selectionBarTransition = useModalTransition(selectionMode, {
    enterType: "spring",
    tension: 92,
    friction: 9,
    exitDurationMs: 170,
  });

  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds([]);
  }, [id]);

  useEffect(() => {
    listAnim.setValue(0);
    Animated.spring(listAnim, {
      toValue: 1,
      tension: 82,
      friction: 8,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [id, filterType, sortOption, layoutMode, listAnim]);
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [sortMenuPos, setSortMenuPos] = useState({ top: 0, right: 0 });
  const sortBtnRef = useRef<View>(null);

  const openAnchoredMenu = (
    btnRef: React.RefObject<View | null>,
    setPos: React.Dispatch<React.SetStateAction<{ top: number; right: number }>>,
    setVisible: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    if (btnRef.current && (btnRef.current as any).measureInWindow) {
      (btnRef.current as any).measureInWindow(
        (x: number, y: number, width: number, height: number) => {
          setPos({
            top: Math.max(50, y + height + 6),
            right: Math.max(16, Dimensions.get("window").width - (x + width)),
          });
          setVisible(true);
        }
      );
    } else {
      setPos({ top: 260, right: 20 });
      setVisible(true);
    }
  };

  const openSortMenu = () => openAnchoredMenu(sortBtnRef, setSortMenuPos, setSortMenuVisible);

  // Folder Quick Action Modal for subcollections
  const [actionTarget, setActionTarget] = useState<FolderActionTarget | null>(null);
  const [targetEditingCol, setTargetEditingCol] = useState<Collection | null>(null);
  const [targetSharingCol, setTargetSharingCol] = useState<Collection | null>(null);
  const [targetDeletingCol, setTargetDeletingCol] = useState<Collection | null>(null);

  // Item Quick Action Modal on post long-press
  const [itemActionTarget, setItemActionTarget] = useState<ItemActionTarget | null>(null);
  const [deletingItem, setDeletingItem] = useState<SavedItem | null>(null);

  const handleOpenLink = async (item: SavedItem) => {
    try {
      await Linking.openURL(item.url);
    } catch {
      Alert.alert("Error", "Tidak dapat membuka tautan.");
    }
  };

  const handleShareItem = async (item: SavedItem) => {
    try {
      if (Platform.OS !== "web" && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(item.url);
      } else {
        await Clipboard.setStringAsync(item.url);
        notifyLinkCopiedToast();
      }
    } catch {
      await Clipboard.setStringAsync(item.url);
      notifyLinkCopiedToast();
    }
  };

  const currentCollection = useMemo(() => {
    return collections.find((c) => c.id === id) || collections[0];
  }, [collections, id]);

  const parentCollection = useMemo(() => {
    if (!currentCollection.parentId) return null;
    return collections.find((c) => c.id === currentCollection.parentId) || null;
  }, [collections, currentCollection]);

  const isSubcollection = Boolean(currentCollection.parentId);

  // Subcollections nested inside this collection (only 1 level allowed)
  const subcollections = useMemo(() => {
    if (isSubcollection) return [];
    return collections.filter((c) => c.parentId === id);
  }, [collections, id, isSubcollection]);

  // Items directly inside this collection
  const collectionItems = useMemo(() => {
    return items.filter((it) => it.collectionId === id);
  }, [items, id]);

  // Filtered and sorted items
  const displayedItems = useMemo(() => {
    let result = [...collectionItems];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.url.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q) ||
          it.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (filterType === "unreviewed") {
      result = result.filter((it) => !it.isReviewed);
    } else if (filterType === "pinned") {
      result = result.filter((it) => it.isPinned);
    } else if (filterType === "deadline") {
      result = result.filter((it) => Boolean(it.deadline));
    }

    if (sortOption === "newest") {
      result.sort((a, b) => b.createdAt - a.createdAt);
    } else if (sortOption === "oldest") {
      result.sort((a, b) => a.createdAt - b.createdAt);
    } else if (sortOption === "title") {
      result.sort((a, b) =>
        a.title
          .trim()
          .localeCompare(b.title.trim(), "id", { sensitivity: "base", numeric: true })
      );
    }

    return result;
  }, [collectionItems, searchQuery, filterType, sortOption]);

  const unreviewedCount = useMemo(
    () => collectionItems.filter((it) => !it.isReviewed).length,
    [collectionItems]
  );
  const pinnedCount = useMemo(
    () => collectionItems.filter((it) => it.isPinned).length,
    [collectionItems]
  );
  const deadlineCount = useMemo(
    () => collectionItems.filter((it) => Boolean(it.deadline)).length,
    [collectionItems]
  );

  const quickFilters = useMemo(
    () => [
      { id: "all" as const, label: "Semua", count: collectionItems.length },
      { id: "unreviewed" as const, label: "Baru", count: unreviewedCount },
      { id: "pinned" as const, label: "Disematkan", count: pinnedCount },
      ...(deadlineCount > 0
        ? [{ id: "deadline" as const, label: "Tenggat", count: deadlineCount }]
        : []),
    ],
    [collectionItems.length, unreviewedCount, pinnedCount, deadlineCount]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItems = useMemo(
    () => collectionItems.filter((it) => selectedIdSet.has(it.id)),
    [collectionItems, selectedIdSet]
  );
  const commonSelectedTags = useMemo(() => {
    if (selectedItems.length === 0) return [];
    const firstTags = selectedItems[0].tags || [];
    return firstTags.filter((tag) =>
      selectedItems.every((it) => it.tags.includes(tag))
    );
  }, [selectedItems]);

  useEffect(() => {
    if (!selectionMode) return;
    const validIds = new Set(collectionItems.map((it) => it.id));
    setSelectedIds((prev) => {
      const next = prev.filter((itemId) => validIds.has(itemId));
      return next.length === prev.length ? prev : next;
    });
  }, [collectionItems, selectionMode]);

  const toggleSelectItem = (itemId: string) => {
    Haptics.selectionAsync();
    setSelectedIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((entry) => entry !== itemId)
        : [...prev, itemId]
    );
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const toggleSelectAllDisplayed = () => {
    Haptics.selectionAsync();
    const displayedIds = displayedItems.map((it) => it.id);
    const allSelected =
      displayedIds.length > 0 &&
      displayedIds.every((itemId) => selectedIdSet.has(itemId));
    setSelectedIds(allSelected ? [] : displayedIds);
  };

  const handleDelete = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    performDeleteCollectionWithUndo(currentCollection);
    router.replace("/home");
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenEntrance triggerKey={id}>
      {/* Top Header matching Figma collection-header */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[
            styles.iconSquareBtn,
            { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            if (!currentCollection.parentId) {
              router.replace("/home");
            } else {
              safeBack(router, `/collection/${currentCollection.parentId}`);
            }
          }}
          accessibilityLabel="Kembali"
        >
          <ChevronLeft size={22} color={theme.text} />
        </TouchableOpacity>

        <View style={styles.headerInfoCol}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            {currentCollection.name}
          </Text>
          <Text style={[styles.headerSub, { color: theme.textMuted }]}>
            {isSubcollection
              ? `${collectionItems.length} simpanan`
              : `${collectionItems.length} simpanan · ${subcollections.length} subkoleksi`}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.focusBtn}
          onPress={() => {
            Haptics.selectionAsync();
            router.push(`/focus?collectionId=${currentCollection.id}`);
          }}
          accessibilityLabel="Mode Fokus"
        >
          <Text style={styles.focusBtnText}>Mode Fokus</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.iconSquareBtn,
            { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            setShowMenuSheet(true);
          }}
          accessibilityLabel="Opsi Koleksi"
        >
          <MoreHorizontal size={20} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Figma Collection Banner */}
        <View
          style={[
            styles.collectionBanner,
            {
              backgroundColor: currentCollection.color,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <View style={[styles.bannerIconSquare, { borderColor: isDark ? "#4A4640" : "#000000" }]}>
            <AppIcon name={currentCollection.icon} size={24} color="#000000" />
          </View>
          <View style={styles.bannerTextCol}>
            <Text style={styles.bannerTag}>
              {parentCollection ? `SUBKOLEKSI · ${parentCollection.name.toUpperCase()}` : "KOLEKSI"}
            </Text>
            <Text style={styles.bannerTitle} numberOfLines={1}>
              {currentCollection.name}
            </Text>
          </View>
        </View>

        {/* Search in this collection */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.surface,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <Search size={16} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder={`Cari di ${currentCollection.name}...`}
            placeholderTextColor={theme.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={16} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Subcollections Section (1 level under root collection) */}
        {!isSubcollection && subcollections.length > 0 && (
          <View style={styles.subSection}>
            <View style={styles.subHead}>
              <Text style={[styles.sectionLabel, { color: theme.text }]}>
                SUBKOLEKSI ({subcollections.length})
              </Text>
              <TouchableOpacity
                style={[
                  styles.addSubBtn,
                  { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowSubSheet(true);
                }}
              >
                <Plus size={12} color={theme.text} strokeWidth={3} />
                <Text style={[styles.addSubBtnText, { color: theme.text }]}>Subkoleksi</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.subGrid}>
              {subcollections.map((sub) => {
                const subItemCount = items.filter((it) => it.collectionId === sub.id).length;
                const subFreshCount = items.filter(
                  (it) => it.collectionId === sub.id && !it.isReviewed
                ).length;
                return (
                  <View key={sub.id} style={styles.gridHalf}>
                    <ManilaFolderCard
                      collection={sub}
                      itemCount={subItemCount}
                      freshCount={subFreshCount}
                      showSubcollectionCount={false}
                      onPress={() => router.push(`/collection/${sub.id}`)}
                      onLongPress={(rect) => {
                        setActionTarget({
                          collection: sub,
                          itemCount: subItemCount,
                          rect,
                        });
                      }}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Quick Filter Chips & Items Section Header */}
        {collectionItems.length > 0 && (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickFilterScroll}
              style={styles.quickFilterRow}
            >
              {quickFilters.map((chip) => {
                const isActive = filterType === chip.id;
                return (
                  <TouchableOpacity
                    key={chip.id}
                    activeOpacity={0.8}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setFilterType(chip.id);
                    }}
                    style={[
                      styles.filterPill,
                      {
                        borderColor: isDark && !isActive ? "#4A4640" : "#000000",
                        backgroundColor: isActive ? "#F7CB54" : theme.surface,
                      },
                      isActive && styles.filterPillShadow,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: isActive ? "#000000" : theme.text },
                      ]}
                    >
                      {chip.label} ({chip.count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.itemsSectionHead}>
              <Text style={[styles.sectionLabel, { color: theme.textMuted, marginBottom: 0 }]}>
                SIMPANAN ({displayedItems.length})
              </Text>

              <View style={styles.sortContainer}>
                <TouchableOpacity
                  style={[
                    styles.compactToolBtn,
                    {
                      backgroundColor: selectionMode ? "#F7CB54" : theme.surface,
                      borderColor: selectionMode ? "#000000" : isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.selectionAsync();
                    if (selectionMode) {
                      exitSelectionMode();
                    } else {
                      setSelectionMode(true);
                    }
                  }}
                  accessibilityLabel={selectionMode ? "Batal pilih banyak" : "Pilih banyak"}
                >
                  <CheckSquare
                    size={13}
                    color={selectionMode ? "#000000" : theme.text}
                    strokeWidth={2.5}
                  />
                  <Text
                    style={[
                      styles.compactToolText,
                      { color: selectionMode ? "#000000" : theme.text },
                    ]}
                  >
                    {selectionMode ? "Batal" : "Pilih"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.layoutToggleBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setLayoutMode((prev) =>
                      prev === "grid" ? "horizontal" : "grid"
                    );
                  }}
                  accessibilityLabel={
                    layoutMode === "grid" ? "Ubah ke tampilan daftar" : "Ubah ke tampilan grid"
                  }
                >
                  {layoutMode === "grid" ? (
                    <List size={14} color={theme.text} strokeWidth={2.5} />
                  ) : (
                    <LayoutGrid size={14} color={theme.text} strokeWidth={2.5} />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  ref={sortBtnRef as any}
                  style={[
                    styles.sortPill,
                    styles.sortDropdownPill,
                    {
                      backgroundColor: theme.surface,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.selectionAsync();
                    openSortMenu();
                  }}
                >
                  <Text style={[styles.sortPillText, { color: theme.text }]} numberOfLines={1}>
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
        )}

        {/* Empty State vs Grid / List */}
        {displayedItems.length === 0 ? (
          <CollectionEmptyState
            searchQuery={searchQuery}
            filterType={filterType}
            isDark={isDark}
            onClearSearch={() => setSearchQuery("")}
            onResetFilter={() => setFilterType("all")}
            onOpenGuide={() => setShowGuideModal(true)}
            onAddLink={() => setShowSaveSheet(true)}
          />
        ) : (
          <Animated.View
            style={[
              layoutMode === "grid" ? styles.itemGrid : styles.itemList,
              {
                opacity: listAnim,
                transform: [
                  {
                    translateY: listAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                  {
                    scale: listAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.98, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            {displayedItems.map((item, index) => (
              <View
                key={`${item.id}-${index}`}
                style={
                  layoutMode === "grid" ? styles.gridHalf : styles.singleItemWrap
                }
              >
                <FigmaItemCard
                  item={item}
                  showCollection={false}
                  layout={layoutMode}
                  selectionMode={selectionMode}
                  isSelected={selectedIdSet.has(item.id)}
                  onPress={() => {
                    if (selectionMode) {
                      toggleSelectItem(item.id);
                    } else {
                      router.push(`/link/${item.id}`);
                    }
                  }}
                  onLongPress={(rect) => {
                    if (selectionMode) return;
                    setItemActionTarget({
                      item,
                      rect,
                      layout: layoutMode,
                    });
                  }}
                />
              </View>
            ))}
          </Animated.View>
        )}
      </ScrollView>
      </ScreenEntrance>

      {/* Multi-Select Floating Batch Bar OR Add FAB */}
      {selectionBarTransition.isRendered ? (
        <Animated.View
          pointerEvents={selectionMode ? "auto" : "none"}
          style={[
            styles.multiSelectBarWrap,
            {
              paddingBottom: Math.max(insets.bottom, 14),
              opacity: selectionBarTransition.progress,
              transform: [
                {
                  translateY: selectionBarTransition.progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [120, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.multiSelectCard,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <View style={styles.multiSelectTopRow}>
              <Text style={[styles.multiSelectCountText, { color: theme.text }]}>
                {selectedIds.length} dipilih
              </Text>
              <View style={styles.multiSelectTopBtns}>
                <TouchableOpacity
                  onPress={toggleSelectAllDisplayed}
                  style={[
                    styles.selectAllChip,
                    {
                      backgroundColor: theme.cardSecondary,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.selectAllChipText, { color: theme.text }]}>
                    {displayedItems.length > 0 &&
                    displayedItems.every((it) => selectedIdSet.has(it.id))
                      ? "Kosongkan"
                      : "Pilih Semua"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={exitSelectionMode}
                  style={[
                    styles.exitSelectBtn,
                    {
                      backgroundColor: theme.cardSecondary,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  accessibilityLabel="Keluar mode pilih"
                >
                  <X size={15} color={theme.text} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.multiSelectActionsRow}>
              <TouchableOpacity
                disabled={selectedIds.length === 0}
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowBatchMoveSheet(true);
                }}
                style={[
                  styles.batchActionBtn,
                  {
                    backgroundColor: "#8FC9FF",
                    opacity: selectedIds.length === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <FolderInput size={14} color="#000000" strokeWidth={2.5} />
                <Text style={styles.batchActionText}>Pindah</Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={selectedIds.length === 0}
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowBatchTagSheet(true);
                }}
                style={[
                  styles.batchActionBtn,
                  {
                    backgroundColor: "#D0B7FF",
                    opacity: selectedIds.length === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <Tag size={14} color="#000000" strokeWidth={2.5} />
                <Text style={styles.batchActionText}>Tag</Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={selectedIds.length === 0}
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  const count = selectedIds.length;
                  markLinksReviewed(selectedIds);
                  exitSelectionMode();
                  showNeoToast({
                    message: `${count} tautan ditandai ditinjau`,
                    tone: "success",
                    durationMs: 2400,
                  });
                }}
                style={[
                  styles.batchActionBtn,
                  {
                    backgroundColor: "#A6E3D1",
                    opacity: selectedIds.length === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <CheckCheck size={14} color="#000000" strokeWidth={2.5} />
                <Text style={styles.batchActionText}>Tinjau</Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={selectedIds.length === 0}
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowBatchDeleteConfirm(true);
                }}
                style={[
                  styles.batchActionBtn,
                  {
                    backgroundColor: "#FF8C79",
                    opacity: selectedIds.length === 0 ? 0.45 : 1,
                  },
                ]}
              >
                <Trash2 size={14} color="#000000" strokeWidth={2.5} />
                <Text style={styles.batchActionText}>Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      ) : (
        <TouchableOpacity
          style={styles.fabBtn}
          activeOpacity={0.85}
          onPress={() => {
            Haptics.selectionAsync();
            setShowSaveSheet(true);
          }}
          accessibilityLabel="Tambah Simpanan ke Koleksi Ini"
        >
          <Plus size={28} color="#000000" strokeWidth={3} />
        </TouchableOpacity>
      )}

      {/* Collection Options Menu Bottom Sheet */}
      <CollectionMenuSheet
        visible={showMenuSheet}
        collectionName={currentCollection.name}
        isSubcollection={isSubcollection}
        isSystem={currentCollection.isSystem}
        canSelectMultiple={collectionItems.length > 0}
        isDark={isDark}
        onClose={() => setShowMenuSheet(false)}
        onAddLink={() => setShowSaveSheet(true)}
        onAddSubcollection={() => setShowSubSheet(true)}
        onStartMultiSelect={() => setSelectionMode(true)}
        onEdit={() => setShowEditSheet(true)}
        onShare={() => setShowShareSheet(true)}
        onDelete={() => setShowDeleteConfirm(true)}
      />

      {/* Save Link Sheet */}
      <SaveLinkSheet
        visible={showSaveSheet}
        collections={collections}
        defaultCollectionId={currentCollection.id}
        onClose={() => setShowSaveSheet(false)}
        onSave={(data) => {
          const saved = addLink({ ...data, collectionId: currentCollection.id });
          setShowSaveSheet(false);
          notifyLinkSavedToast(currentCollection.name, () =>
            router.push(`/link/${saved.id}`)
          );
        }}
        onRequestCreateCollection={() => {
          setShowSaveSheet(false);
          setTimeout(() => setShowSubSheet(true), 200);
        }}
      />

      {/* Edit Collection Sheet */}
      <CollectionFormSheet
        visible={showEditSheet}
        editingCollection={currentCollection}
        existingCollections={collections}
        onClose={() => setShowEditSheet(false)}
        onSave={(data) => {
          const wasSubcollection = Boolean(currentCollection.parentId);
          updateCollection(currentCollection.id, data);
          setShowEditSheet(false);
          // Jika subkoleksi diubah menjadi koleksi utama (tanpa induk), arahkan langsung ke /home
          if (wasSubcollection && !data.parentId) {
            router.replace("/home");
          }
        }}
      />

      {/* Add Subcollection Sheet */}
      <CollectionFormSheet
        visible={showSubSheet}
        defaultParentId={currentCollection.id}
        existingCollections={collections}
        onClose={() => setShowSubSheet(false)}
        onSave={(data) => {
          addCollection(data);
          setShowSubSheet(false);
          // Jika pengguna memilih menjadi koleksi utama (tanpa induk), arahkan ke /home
          if (!data.parentId) {
            router.replace("/home");
          }
        }}
      />

      {/* Share Collection Sheet */}
      <ShareCollectionSheet
        visible={showShareSheet}
        collection={currentCollection}
        items={items}
        subcollections={subcollections}
        onClose={() => setShowShareSheet(false)}
      />

      {/* Share Guide Modal */}
      <ShareGuideModal
        visible={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      {/* Delete Confirmation Modal */}
      <NeoConfirmModal
        visible={showDeleteConfirm}
        title={`Hapus "${currentCollection.name}"?`}
        message="Folder ini akan dihapus. Semua link di dalamnya akan dipindahkan ke folder 'Utama'."
        confirmText="Hapus Koleksi"
        cancelText="Batal"
        isDestructive
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      {/* Subcollection Quick Action Modal on Long Press */}
      <FolderQuickActionModal
        visible={!!actionTarget}
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onEdit={(col) => setTargetEditingCol(col)}
        onShare={(col) => setTargetSharingCol(col)}
        onDelete={(col) => setTargetDeletingCol(col)}
        onOpen={(col) => router.push(`/collection/${col.id}`)}
      />

      {/* Share Subcollection Sheet */}
      <ShareCollectionSheet
        visible={!!targetSharingCol}
        collection={targetSharingCol}
        items={items}
        subcollections={
          targetSharingCol
            ? collections.filter((c) => c.parentId === targetSharingCol.id)
            : []
        }
        onClose={() => setTargetSharingCol(null)}
      />

      {/* Edit Subcollection Sheet */}
      <CollectionFormSheet
        visible={!!targetEditingCol}
        editingCollection={targetEditingCol}
        existingCollections={collections}
        onClose={() => setTargetEditingCol(null)}
        onSave={(data) => {
          if (targetEditingCol) {
            updateCollection(targetEditingCol.id, data);
          }
          setTargetEditingCol(null);
          // Jika subkoleksi dipindahkan menjadi koleksi utama, arahkan ke /home
          if (!data.parentId) {
            router.replace("/home");
          }
        }}
      />

      {/* Delete Subcollection Confirmation Modal */}
      <NeoConfirmModal
        visible={!!targetDeletingCol}
        title={targetDeletingCol ? `Hapus "${targetDeletingCol.name}"?` : "Hapus Subkoleksi?"}
        message="Subkoleksi ini akan dihapus. Semua tautan di dalamnya akan dipindahkan dengan aman ke koleksi 'Utama'."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDestructive
        onConfirm={() => {
          if (targetDeletingCol) {
            performDeleteCollectionWithUndo(targetDeletingCol);
            setTargetDeletingCol(null);
          }
        }}
        onCancel={() => setTargetDeletingCol(null)}
      />

      {/* Item Quick Action Modal on Long Press */}
      <ItemQuickActionModal
        visible={!!itemActionTarget}
        target={itemActionTarget}
        onClose={() => setItemActionTarget(null)}
        onOpenLink={handleOpenLink}
        onTogglePin={(it) => {
          togglePin(it.id);
          notifyTogglePinToast(it.isPinned);
        }}
        onShare={handleShareItem}
        onDelete={(it) => setDeletingItem(it)}
        onOpenDetail={(it) => router.push(`/link/${it.id}`)}
      />

      {/* Delete Item Confirmation Modal */}
      <NeoConfirmModal
        visible={!!deletingItem}
        title={`Hapus Simpanan?`}
        message={
          deletingItem
            ? `Hapus "${deletingItem.title}"? Kamu bisa membatalkannya lewat tombol Urungkan.`
            : ""
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDestructive
        onConfirm={() => {
          if (deletingItem) {
            performDeleteLinkWithUndo(deletingItem);
            setDeletingItem(null);
          }
        }}
        onCancel={() => setDeletingItem(null)}
      />

      {/* Sort Menu Modal Dropdown */}
      <NeoDropdownMenuModal
        visible={sortMenuVisible}
        title="URUTKAN SIMPANAN"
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

      {/* Batch Move Collection Sheet */}
      <MoveCollectionSheet
        visible={showBatchMoveSheet}
        collections={collections}
        currentCollectionId={currentCollection.id}
        onClose={() => setShowBatchMoveSheet(false)}
        onMove={(targetColId) => {
          const movedCount = selectedIds.length;
          moveLinks(selectedIds, targetColId);
          setShowBatchMoveSheet(false);
          exitSelectionMode();
          const colName = collections.find((c) => c.id === targetColId)?.name;
          showNeoToast({
            message: colName
              ? `${movedCount} tautan dipindah ke ${colName}`
              : `${movedCount} tautan dipindahkan`,
            tone: "success",
            durationMs: 2600,
          });
        }}
      />

      {/* Batch Tag Manager Sheet */}
      <TagManagerSheet
        visible={showBatchTagSheet}
        tags={commonSelectedTags}
        onClose={() => setShowBatchTagSheet(false)}
        onAddTag={(tag) => {
          addTagToLinks(selectedIds, tag);
          showNeoToast({
            message: `Tag #${tag} ditambahkan ke ${selectedIds.length} tautan`,
            tone: "success",
            durationMs: 2200,
          });
        }}
        onRemoveTag={(tag) => {
          removeTagFromLinks(selectedIds, tag);
          showNeoToast({
            message: `Tag #${tag} dilepas dari ${selectedIds.length} tautan`,
            tone: "info",
            durationMs: 2200,
          });
        }}
      />

      {/* Batch Delete Confirmation Modal */}
      <NeoConfirmModal
        visible={showBatchDeleteConfirm}
        title={`Hapus ${selectedIds.length} Simpanan?`}
        message={`Hapus ${selectedItems.length} tautan terpilih dari koleksi ini? Kamu bisa membatalkannya lewat tombol Urungkan.`}
        confirmText="Ya, Hapus Semua"
        cancelText="Batal"
        isDestructive
        onConfirm={() => {
          performDeleteLinksWithUndo(selectedItems);
          setShowBatchDeleteConfirm(false);
          exitSelectionMode();
        }}
        onCancel={() => setShowBatchDeleteConfirm(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 2,
    gap: 10,
  },
  iconSquareBtn: {
    width: 42,
    height: 42,
    borderWidth: 2,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  headerInfoCol: {
    flex: 1,
    paddingRight: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 10,
    fontWeight: "600",
    marginTop: 2,
  },
  focusBtn: {
    height: 38,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 6,
    backgroundColor: "#F7CB54",
    paddingHorizontal: 12,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  focusBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 110,
  },
  collectionBanner: {
    height: 90,
    borderWidth: 2,
    borderRadius: 8,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    marginBottom: 16,
  },
  bannerIconSquare: {
    width: 48,
    height: 48,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  bannerTextCol: {
    flex: 1,
  },
  bannerTag: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.8,
    color: "#111111",
  },
  bannerTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#000000",
    marginTop: 2,
  },
  breadcrumbBar: {
    marginBottom: 12,
  },
  breadcrumbText: {
    fontSize: 12,
    fontWeight: "700",
  },
  searchBar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 12,
    gap: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  subSection: {
    marginBottom: 24,
  },
  subHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  addSubBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addSubBtnText: {
    fontSize: 11,
    fontWeight: "800",
  },
  subGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  compactSubCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 2,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  compactSubCardShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  compactSubCardPressed: {
    transform: [{ translateX: 1.5 }, { translateY: 1.5 }],
  },
  compactSubIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1.8,
    justifyContent: "center",
    alignItems: "center",
  },
  compactSubTextCol: {
    flex: 1,
    minWidth: 0,
  },
  compactSubName: {
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 1,
  },
  compactSubCount: {
    fontSize: 11,
    fontWeight: "600",
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 18,
    flexWrap: "wrap",
  },
  filterPill: {
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "transparent",
  },
  filterPillActive: {
    backgroundColor: "#F7CB54",
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: "800",
  },
  filterPillTextActive: {
    color: "#000000",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  itemGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  itemList: {
    flexDirection: "column",
  },
  gridHalf: {
    width: "47.5%",
    marginBottom: 18,
  },
  quickFilterRow: {
    marginBottom: 14,
  },
  quickFilterScroll: {
    gap: 8,
    paddingRight: 4,
  },
  filterPillShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  compactToolBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  compactToolText: {
    fontSize: 11,
    fontWeight: "800",
  },
  layoutToggleBtn: {
    width: 32,
    height: 30,
    borderWidth: 2,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  multiSelectBarWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 0,
    zIndex: 98,
    alignItems: "center",
  },
  multiSelectCard: {
    width: "100%",
    maxWidth: 480,
    borderWidth: 2,
    borderRadius: 16,
    padding: 12,
    gap: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  multiSelectTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  multiSelectCountText: {
    fontSize: 14,
    fontWeight: "900",
  },
  multiSelectTopBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectAllChip: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selectAllChipText: {
    fontSize: 11,
    fontWeight: "800",
  },
  exitSelectBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  multiSelectActionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  batchActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  batchActionText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  fabBtn: {
    position: "absolute",
    bottom: 24,
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 6,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
    zIndex: 99,
  },
  itemsSectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  singleItemWrap: {
    width: "100%",
    marginBottom: 18,
  },
  sortContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sortPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  sortDropdownPill: {
    width: 100,
  },
  sortPillText: {
    fontSize: 11,
    fontWeight: "800",
    flex: 1,
    textAlign: "left",
  },
});
