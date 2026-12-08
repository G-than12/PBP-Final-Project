import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  StyleSheet,
  Dimensions,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ChevronLeft,
  Search,
  MoreHorizontal,
  X,
  ChevronDown,
  Clock,
  History,
  ArrowDownAZ,
  LayoutGrid,
  List,
  CheckSquare,
} from "lucide-react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { SortOption } from "../../src/types/models";
import { THEME_LIGHT, THEME_DARK } from "../../src/constants/theme";
import { AppIcon } from "../../src/components/ui/AppIcon";
import { FigmaItemCard } from "../../src/components/ui/FigmaItemCard";
import {
  QuickActionModalsHost,
  FolderActionTarget,
  ItemActionTarget,
} from "../../src/components/shared/QuickActionModalsHost";
import { NeoConfirmModal } from "../../src/components/ui/NeoConfirmModal";
import { NeoButton } from "../../src/components/ui/NeoButton";
import { NeoDropdownMenuModal } from "../../src/components/ui/NeoDropdownMenuModal";
import { CollectionEmptyState } from "../../src/components/collection/CollectionEmptyState";
import { CollectionMenuSheet } from "../../src/components/collection/CollectionMenuSheet";
import { CollectionSubfoldersSection } from "../../src/components/collection/CollectionSubfoldersSection";
import { CollectionBatchActionBar } from "../../src/components/collection/CollectionBatchActionBar";
import {
  CollectionQuickFilterType,
  buildCollectionQuickFilters,
  filterAndSortCollectionItems,
  getCommonTagsAmongItems,
} from "../../src/components/collection/collectionFilters";
import { HomeSpeedDialFab } from "../../src/components/home/HomeSpeedDialFab";
import { useDebouncedValue } from "../../src/hooks/useDebouncedValue";
import { countUrgentDeadlines } from "../../src/utils/deadlineNumberDetector";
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
  notifyLinkSavedToast,
  performDeleteCollectionWithUndo,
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
  const moveLinks = useSimpanInStore((state) => state.moveLinks);
  const markLinksReviewed = useSimpanInStore((state) => state.markLinksReviewed);
  const addTagToLinks = useSimpanInStore((state) => state.addTagToLinks);
  const removeTagFromLinks = useSimpanInStore(
    (state) => state.removeTagFromLinks
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] =
    useState<CollectionQuickFilterType>("all");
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

  const [sortOption, setSortOption] = useState<SortOption>("newest");
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 160);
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

  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [sortMenuPos, setSortMenuPos] = useState({ top: 0, right: 0 });
  const sortBtnRef = useRef<React.ComponentRef<typeof TouchableOpacity>>(null);

  const openSortMenu = () => {
    const node = sortBtnRef.current as {
      measureInWindow?: (
        cb: (x: number, y: number, width: number, height: number) => void
      ) => void;
    } | null;
    if (node?.measureInWindow) {
      node.measureInWindow(
        (x: number, y: number, width: number, height: number) => {
          setSortMenuPos({
            top: Math.max(50, y + height + 6),
            right: Math.max(16, Dimensions.get("window").width - (x + width)),
          });
          setSortMenuVisible(true);
        }
      );
    } else {
      setSortMenuPos({ top: 260, right: 20 });
      setVisibleFallback();
    }
  };

  const setVisibleFallback = () => setSortMenuVisible(true);

  const [actionTarget, setActionTarget] = useState<FolderActionTarget | null>(
    null
  );
  const [itemActionTarget, setItemActionTarget] =
    useState<ItemActionTarget | null>(null);

  const currentCollection = useMemo(() => {
    return collections.find((c) => c.id === id) || null;
  }, [collections, id]);

  const parentCollection = useMemo(() => {
    if (!currentCollection?.parentId) return null;
    return collections.find((c) => c.id === currentCollection.parentId) || null;
  }, [collections, currentCollection]);

  const isSubcollection = Boolean(currentCollection?.parentId);

  const subcollections = useMemo(() => {
    if (isSubcollection) return [];
    return collections.filter((c) => c.parentId === id);
  }, [collections, id, isSubcollection]);

  const collectionItems = useMemo(() => {
    return items.filter((it) => it.collectionId === id);
  }, [items, id]);

  const displayedItems = useMemo(
    () =>
      filterAndSortCollectionItems(
        collectionItems,
        debouncedSearchQuery,
        filterType,
        sortOption
      ),
    [collectionItems, debouncedSearchQuery, filterType, sortOption]
  );

  const quickFilters = useMemo(
    () => buildCollectionQuickFilters(collectionItems),
    [collectionItems]
  );
  const urgentDeadlinesCount = useMemo(
    () => countUrgentDeadlines(items),
    [items]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItems = useMemo(
    () => collectionItems.filter((it) => selectedIdSet.has(it.id)),
    [collectionItems, selectedIdSet]
  );
  const commonSelectedTags = useMemo(
    () => getCommonTagsAmongItems(selectedItems),
    [selectedItems]
  );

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
    if (!currentCollection) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    performDeleteCollectionWithUndo(currentCollection);
    router.replace("/home");
  };

  if (!currentCollection) {
    return (
      <SafeAreaView
        edges={["top"]}
        style={[
          styles.container,
          styles.notFoundWrap,
          { backgroundColor: theme.background },
        ]}
      >
        <Text style={[styles.notFoundText, { color: theme.textMuted }]}>
          Koleksi tidak ditemukan atau sudah dihapus.
        </Text>
        <NeoButton
          variant="yellow"
          size="md"
          onPress={() => router.replace("/home")}
        >
          Kembali ke Beranda
        </NeoButton>
      </SafeAreaView>
    );
  }

  const allDisplayedSelected =
    displayedItems.length > 0 &&
    displayedItems.every((it) => selectedIdSet.has(it.id));

  const collectionListHeader = (
    <>
      {/* Collection Banner */}
      <View
        style={[
          styles.collectionBanner,
          {
            backgroundColor: currentCollection.color,
            borderColor: isDark ? "#4A4640" : "#000000",
          },
        ]}
      >
        <View
          style={[
            styles.bannerIconSquare,
            { borderColor: isDark ? "#4A4640" : "#000000" },
          ]}
        >
          <AppIcon name={currentCollection.icon} size={24} color="#000000" />
        </View>
        <View style={styles.bannerTextCol}>
          <Text style={styles.bannerTag}>
            {parentCollection
              ? `SUBKOLEKSI · ${parentCollection.name.toUpperCase()}`
              : "KOLEKSI"}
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
          <TouchableOpacity
            onPress={() => setSearchQuery("")}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Hapus pencarian"
          >
            <X size={16} color={theme.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Subcollections Section */}
      {!isSubcollection && (
        <CollectionSubfoldersSection
          subcollections={subcollections}
          items={items}
          isDark={isDark}
          theme={theme}
          onPressAddSubcollection={() => setShowSubSheet(true)}
          onOpenSubcollection={(subId) => router.push(`/collection/${subId}`)}
          onLongPressSubcollection={(sub, itemCount, rect) =>
            setActionTarget({ collection: sub, itemCount, rect })
          }
        />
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
                  accessibilityRole="tab"
                  accessibilityLabel={`${chip.label} (${chip.count})`}
                  accessibilityState={{ selected: isActive }}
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
                    maxFontSizeMultiplier={1.25}
                  >
                    {chip.label} ({chip.count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.itemsSectionHead}>
            <Text
              style={[
                styles.sectionLabel,
                { color: theme.textMuted, marginBottom: 0 },
              ]}
            >
              SIMPANAN ({displayedItems.length})
            </Text>

            <View style={styles.sortContainer}>
              <TouchableOpacity
                style={[
                  styles.compactToolBtn,
                  {
                    backgroundColor: selectionMode ? "#F7CB54" : theme.surface,
                    borderColor: selectionMode
                      ? "#000000"
                      : isDark
                      ? "#4A4640"
                      : "#000000",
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
                accessibilityRole="button"
                accessibilityLabel={
                  selectionMode ? "Batal pilih banyak" : "Pilih banyak"
                }
                accessibilityState={{ checked: selectionMode }}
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
                  maxFontSizeMultiplier={1.2}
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
                accessibilityRole="button"
                accessibilityLabel={
                  layoutMode === "grid"
                    ? "Ubah ke tampilan daftar"
                    : "Ubah ke tampilan grid"
                }
              >
                {layoutMode === "grid" ? (
                  <List size={14} color={theme.text} strokeWidth={2.5} />
                ) : (
                  <LayoutGrid size={14} color={theme.text} strokeWidth={2.5} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                ref={sortBtnRef}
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
                accessibilityRole="button"
                accessibilityLabel="Urutkan simpanan"
                accessibilityState={{ expanded: sortMenuVisible }}
              >
                <Text
                  style={[styles.sortPillText, { color: theme.text }]}
                  numberOfLines={1}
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
      )}
    </>
  );

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <ScreenEntrance triggerKey={id}>
        {/* Top Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            style={[
              styles.iconSquareBtn,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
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
            <Text
              style={[styles.headerTitle, { color: theme.text }]}
              numberOfLines={1}
            >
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
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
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

        <FlatList
          key={layoutMode}
          data={displayedItems}
          numColumns={layoutMode === "grid" ? 2 : 1}
          keyExtractor={(item, index) => `${item.id}-${index}`}
          columnWrapperStyle={
            layoutMode === "grid" ? styles.flatGridRow : undefined
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS !== "web"}
          ListHeaderComponent={collectionListHeader}
          ListEmptyComponent={
            <CollectionEmptyState
              searchQuery={searchQuery}
              filterType={filterType}
              isDark={isDark}
              onClearSearch={() => setSearchQuery("")}
              onResetFilter={() => setFilterType("all")}
              onOpenGuide={() => setShowGuideModal(true)}
            />
          }
          renderItem={({ item }) => (
            <View
              style={
                layoutMode === "grid"
                  ? styles.gridHalf
                  : styles.singleItemWrap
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
          )}
        />
      </ScreenEntrance>

      {/* Multi-Select Floating Batch Bar OR Add FAB */}
      {selectionBarTransition.isRendered ? (
        <CollectionBatchActionBar
          visible={selectionMode}
          progress={selectionBarTransition.progress}
          bottomInset={insets.bottom}
          selectedCount={selectedIds.length}
          allDisplayedSelected={allDisplayedSelected}
          isDark={isDark}
          theme={theme}
          onToggleSelectAll={toggleSelectAllDisplayed}
          onExit={exitSelectionMode}
          onOpenMove={() => setShowBatchMoveSheet(true)}
          onOpenTag={() => setShowBatchTagSheet(true)}
          onMarkReviewed={() => {
            const count = selectedIds.length;
            markLinksReviewed(selectedIds);
            exitSelectionMode();
            showNeoToast({
              message: `${count} tautan ditandai ditinjau`,
              tone: "success",
              durationMs: 2400,
            });
          }}
          onOpenDelete={() => setShowBatchDeleteConfirm(true)}
        />
      ) : (
        <HomeSpeedDialFab
          isDark={isDark}
          urgentDeadlinesCount={urgentDeadlinesCount}
          onOpenCalendar={() => router.push("/calendar")}
          onOpenSaveLink={() => setShowSaveSheet(true)}
        />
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
          const targetColId = data.collectionId || currentCollection.id;
          const saved = addLink({ ...data, collectionId: targetColId });
          setShowSaveSheet(false);
          const targetColName =
            collections.find((c) => c.id === saved.collectionId)?.name ||
            currentCollection.name;
          notifyLinkSavedToast(targetColName, () =>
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

      {/* Subcollection & Item Long-Press Quick Action Modals */}
      <QuickActionModalsHost
        folderActionTarget={actionTarget}
        onClearFolderAction={() => setActionTarget(null)}
        itemActionTarget={itemActionTarget}
        onClearItemAction={() => setItemActionTarget(null)}
        deleteFolderFallbackTitle="Hapus Subkoleksi?"
        onAfterUpdateCollection={(prevCol, data) => {
          if (prevCol.parentId && !data.parentId) {
            router.replace("/home");
          }
        }}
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
  notFoundWrap: {
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  notFoundText: {
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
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
  filterPill: {
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "transparent",
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: "800",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  flatGridRow: {
    justifyContent: "space-between",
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
