import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  StyleSheet,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Search, X, ChevronRight, ChevronLeft, Pin, Folder, Bookmark, Tag, Clock } from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import { Collection, SavedItem } from "../src/types/models";
import { useDebouncedValue } from "../src/hooks/useDebouncedValue";
import { useCollectionStats } from "../src/hooks/useCollectionStats";
import { THEME_LIGHT, THEME_DARK, WEB_INPUT_RESET } from "../src/constants/theme";
import { AppIcon } from "../src/components/ui/AppIcon";
import { FigmaItemCard, type ItemLayoutRect } from "../src/components/ui/FigmaItemCard";
import { ManilaFolderCard, type FolderLayoutRect } from "../src/components/ui/ManilaFolderCard";
import { NeoHeader } from "../src/components/ui/NeoHeader";
import { TagBadge } from "../src/components/ui/TagBadge";
import {
  QuickActionModalsHost,
  FolderActionTarget,
  ItemActionTarget,
} from "../src/components/shared/QuickActionModalsHost";
import {
  SEARCH_CATEGORY_TABS,
  SearchCategoryTab,
  SearchEmptyCard,
  SearchLibraryStatsCard,
  SearchSectionHeader,
  SearchStatTabDescriptor,
  SearchTabType,
} from "../src/components/search/SearchShared";
import { resolveItemPlatform } from "../src/utils/metadataParser";
import { safeBack } from "../src/utils/navigation";
import { dismissKeyboardSafe, runAfterKeyboardDismiss } from "../src/utils/keyboard";

const keyExtractorById = (entity: { id: string }) => entity.id;

interface SearchItemGridCellProps {
  item: SavedItem;
  collection?: Collection;
  showCollection: boolean;
  onOpenItem: (item: SavedItem) => void;
  onLongPressItem: (rect: ItemLayoutRect, item: SavedItem) => void;
}

const SearchItemGridCell = React.memo(function SearchItemGridCell({
  item,
  collection,
  showCollection,
  onOpenItem,
  onLongPressItem,
}: SearchItemGridCellProps) {
  return (
    <View style={styles.gridHalf}>
      <FigmaItemCard
        item={item}
        collection={collection}
        showCollection={showCollection}
        onPress={onOpenItem}
        onLongPress={onLongPressItem}
      />
    </View>
  );
});

interface SearchCollectionGridCellProps {
  collection: Collection;
  itemCount: number;
  onOpenCollection: (collection: Collection) => void;
  onLongPressCollection: (
    rect: FolderLayoutRect,
    collection: Collection,
    itemCount: number
  ) => void;
}

const SearchCollectionGridCell = React.memo(function SearchCollectionGridCell({
  collection,
  itemCount,
  onOpenCollection,
  onLongPressCollection,
}: SearchCollectionGridCellProps) {
  const handleLongPress = useCallback(
    (rect: FolderLayoutRect, col: Collection) => {
      onLongPressCollection(rect, col, itemCount);
    },
    [onLongPressCollection, itemCount]
  );

  return (
    <View style={styles.gridHalf}>
      <ManilaFolderCard
        collection={collection}
        itemCount={itemCount}
        onPress={onOpenCollection}
        onLongPress={handleLongPress}
      />
    </View>
  );
});

export default function SearchScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const items = useSimpanInStore((state) => state.items);
  const collections = useSimpanInStore((state) => state.collections);
  const collectionStats = useCollectionStats();

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 160);
  const [activeTab, setActiveTab] = useState<SearchTabType>("Ringkasan");
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const flatListRef = useRef<FlatList<SavedItem | Collection>>(null);
  const searchInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [statsGridWidth, setStatsGridWidth] = useState(0);

  const indicatorX = useRef(new Animated.Value(0)).current;
  const indicatorOpacity = useRef(new Animated.Value(0)).current;
  const tabContentAnim = useRef(new Animated.Value(1)).current;
  const hasMountedTabAnimRef = useRef(false);
  const prevTabRef = useRef<SearchTabType>("Ringkasan");
  const backTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const useNative = Platform.OS !== "web";

  useEffect(() => {
    return () => {
      if (backTimerRef.current) {
        clearTimeout(backTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (statsGridWidth <= 0) return;

    const colWidth = statsGridWidth / 4;
    if (activeTab === "Ringkasan") {
      Animated.timing(indicatorOpacity, {
        toValue: 0,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: useNative,
      }).start();
    } else {
      const idx = SEARCH_CATEGORY_TABS.indexOf(activeTab);
      const targetX = idx * colWidth + 3;
      if (prevTabRef.current === "Ringkasan") {
        indicatorX.setValue(targetX);
        Animated.spring(indicatorOpacity, {
          toValue: 1,
          tension: 95,
          friction: 9,
          useNativeDriver: useNative,
        }).start();
      } else {
        Animated.parallel([
          Animated.spring(indicatorX, {
            toValue: targetX,
            tension: 92,
            friction: 10,
            useNativeDriver: useNative,
          }),
          Animated.timing(indicatorOpacity, {
            toValue: 1,
            duration: 120,
            useNativeDriver: useNative,
          }),
        ]).start();
      }
    }
    prevTabRef.current = activeTab;
  }, [activeTab, statsGridWidth, indicatorX, indicatorOpacity, useNative]);

  useEffect(() => {
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, Platform.OS === "web" ? 50 : 290);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hasMountedTabAnimRef.current) {
      hasMountedTabAnimRef.current = true;
      tabContentAnim.setValue(1);
      return;
    }
    tabContentAnim.setValue(0);
    Animated.timing(tabContentAnim, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: useNative,
    }).start();
  }, [activeTab, selectedTagFilter, tabContentAnim, useNative]);

  const [actionTarget, setActionTarget] = useState<FolderActionTarget | null>(null);
  const [itemActionTarget, setItemActionTarget] = useState<ItemActionTarget | null>(null);

  const activeQuery = debouncedQuery.trim();

  const filteredItems = useMemo(() => {
    if (!activeQuery) return items;
    const q = activeQuery.toLowerCase();
    return items.filter((x) => {
      const deadlineMatch =
        Boolean(x.deadline) &&
        (q.includes("deadline") || q.includes("tenggat") || q.includes("lomba"));
      return (
        deadlineMatch ||
        `${x.title} ${resolveItemPlatform(x.source, x.url)} ${x.description} ${x.notes} ${x.tags.join(" ")}`
          .toLowerCase()
          .includes(q)
      );
    });
  }, [items, activeQuery]);

  const filteredCollections = useMemo(() => {
    if (!activeQuery) return collections;
    const q = activeQuery.toLowerCase();
    return collections.filter((x) => x.name.toLowerCase().includes(q));
  }, [collections, activeQuery]);

  const pinnedItems = useMemo(() => {
    return filteredItems.filter((i) => i.isPinned);
  }, [filteredItems]);

  const allTags = useMemo(() => {
    const counts: Record<string, number> = {};
    const sourceItems = activeQuery ? filteredItems : items;
    for (const it of sourceItems) {
      for (const t of it.tags) {
        counts[t] = (counts[t] || 0) + 1;
      }
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [items, filteredItems, activeQuery]);

  const filteredItemsForSelectedTag = useMemo(() => {
    if (!selectedTagFilter) return [];
    const cleanFilter = selectedTagFilter.toLowerCase().replace(/^#+/, "");
    return items.filter((item) =>
      item.tags.some((t) => t.toLowerCase().replace(/^#+/, "") === cleanFilter)
    );
  }, [items, selectedTagFilter]);

  const scrollToTop = useCallback(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const handleTabPress = useCallback(
    (tab: SearchCategoryTab) => {
      Haptics.selectionAsync();
      setSelectedTagFilter(null);
      scrollToTop();
      setActiveTab((prev) => (prev === tab ? "Ringkasan" : tab));
    },
    [scrollToTop]
  );

  const handleOpenItem = useCallback(
    (item: SavedItem) => {
      dismissKeyboardSafe(searchInputRef);
      router.push(`/link/${item.id}`);
    },
    [router]
  );

  const handleLongPressItem = useCallback(
    (rect: ItemLayoutRect, item: SavedItem) => {
      dismissKeyboardSafe(searchInputRef);
      setItemActionTarget({ item, rect });
    },
    []
  );

  const handleOpenCollection = useCallback(
    (col: Collection) => {
      dismissKeyboardSafe(searchInputRef);
      router.push(`/collection/${col.id}`);
    },
    [router]
  );

  const handleLongPressCollection = useCallback(
    (rect: FolderLayoutRect, col: Collection, itemCount: number) => {
      dismissKeyboardSafe(searchInputRef);
      setActionTarget({ collection: col, itemCount, rect });
    },
    []
  );

  const statTabs: SearchStatTabDescriptor[] = useMemo(
    () => [
      {
        id: "Koleksi",
        icon: Folder,
        count: collectionStats.totalCollections,
        label: "Koleksi",
        activeFill: "#8FC9FF",
      },
      {
        id: "Simpanan",
        icon: Bookmark,
        count: collectionStats.totalItems,
        label: "Simpanan",
        activeFill: "#A6E3D1",
      },
      {
        id: "Disematkan",
        icon: Pin,
        count: pinnedItems.length,
        label: "Disematkan",
        activeFill: "#FF8C79",
      },
      {
        id: "Tag",
        icon: Tag,
        count: allTags.length,
        label: "Tag",
        activeFill: "#D0B7FF",
      },
    ],
    [
      collectionStats.totalCollections,
      collectionStats.totalItems,
      pinnedItems.length,
      allTags.length,
    ]
  );

  const tabAnimStyle = {
    flex: 1,
    opacity: tabContentAnim,
    transform: [
      {
        translateY: tabContentAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
    ],
  };

  const isItemFlatListTab =
    activeTab === "Simpanan" ||
    activeTab === "Disematkan" ||
    (activeTab === "Tag" && Boolean(selectedTagFilter)) ||
    (activeTab === "Ringkasan" && activeQuery.length > 0);

  const isFlatListTab = activeTab === "Koleksi" || isItemFlatListTab;

  const activeItemFlatListConfig = useMemo(() => {
    if (activeTab === "Ringkasan" && activeQuery.length > 0) {
      return {
        data: filteredItems,
        showCollection: true,
        header: (
          <>
            <View style={styles.searchResultBanner}>
              <Search size={14} color={theme.textSecondary} strokeWidth={2.2} />
              <Text style={[styles.searchPrompt, { color: theme.textSecondary }]}>
                {filteredItems.length + filteredCollections.length} hasil ditemukan untuk "{activeQuery}"
              </Text>
            </View>

            {filteredCollections.length > 0 && (
              <View style={styles.matchedSection}>
                <Text style={[styles.sectionEyebrow, { color: theme.textMuted }]}>
                  KOLEKSI TERKAIT ({filteredCollections.length})
                </Text>
                {filteredCollections.map((col) => {
                  const count =
                    collectionStats.itemCountByCollection.get(col.id) ?? 0;
                  return (
                    <TouchableOpacity
                      key={col.id}
                      style={[
                        styles.collectionListRow,
                        {
                          backgroundColor: theme.surface,
                          borderColor: isDark ? "#4A4640" : "#000000",
                        },
                      ]}
                      onPress={() => router.push(`/collection/${col.id}`)}
                    >
                      <View style={[styles.colRowIcon, { backgroundColor: col.color }]}>
                        <AppIcon name={col.icon} size={18} color="#000000" />
                      </View>
                      <View style={styles.colRowText}>
                        <Text style={[styles.colRowTitle, { color: theme.text }]}>
                          {col.name}
                        </Text>
                        <Text style={[styles.colRowCount, { color: theme.textMuted }]}>
                          {count} simpanan
                        </Text>
                      </View>
                      <ChevronRight size={18} color={theme.textSecondary} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {filteredItems.length > 0 && (
              <Text style={[styles.sectionEyebrow, { color: theme.textMuted, marginBottom: 10 }]}>
                SIMPANAN TERKAIT ({filteredItems.length})
              </Text>
            )}
          </>
        ),
        empty:
          filteredCollections.length === 0 ? (
            <SearchEmptyCard
              title="Hasil tidak ditemukan"
              subtitle="Coba cari dengan kata kunci lain."
              isDark={isDark}
              theme={theme}
            />
          ) : undefined,
      };
    }

    if (activeTab === "Simpanan") {
      return {
        data: filteredItems,
        showCollection: true,
        header: (
          <SearchSectionHeader
            icon={<Bookmark size={16} color={isDark ? "#A6E3D1" : "#000000"} strokeWidth={2.5} />}
            label={`SEMUA SIMPANAN (${filteredItems.length})`}
            textColor={theme.text}
          />
        ),
        empty: (
          <SearchEmptyCard
            icon={<Bookmark size={22} color="#000000" strokeWidth={2.5} />}
            iconBg="#A6E3D1"
            title="Link tidak ditemukan"
            subtitle={
              activeQuery
                ? `Tidak ada link yang cocok dengan "${activeQuery}"`
                : "Belum ada tautan yang disimpan."
            }
            isDark={isDark}
            theme={theme}
          />
        ),
      };
    }

    if (activeTab === "Disematkan") {
      return {
        data: pinnedItems,
        showCollection: true,
        header: (
          <SearchSectionHeader
            icon={<Pin size={16} color={isDark ? "#F7CB54" : "#000000"} strokeWidth={2.5} />}
            label={`SIMPANAN DISEMATKAN (${pinnedItems.length})`}
            textColor={theme.text}
          />
        ),
        empty: (
          <SearchEmptyCard
            icon={<Pin size={22} color="#000000" strokeWidth={2.5} />}
            iconBg="#F7CB54"
            title="Belum ada simpanan disematkan"
            subtitle={
              activeQuery
                ? `Tidak ada simpanan tersemat yang cocok dengan "${activeQuery}"`
                : "Sematkan tautan penting untuk melihatnya dengan cepat di sini."
            }
            isDark={isDark}
            theme={theme}
          />
        ),
      };
    }

    if (activeTab === "Tag" && selectedTagFilter) {
      return {
        data: filteredItemsForSelectedTag,
        showCollection: false,
        header: (
          <>
            <View style={styles.tagFilterHeaderRow}>
              <TouchableOpacity
                style={[
                  styles.tagBackSquareBtn,
                  {
                    backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedTagFilter(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Kembali ke semua tag"
                activeOpacity={0.8}
              >
                <ChevronLeft size={22} color={theme.text} strokeWidth={2.8} />
              </TouchableOpacity>

              <TagBadge
                name={selectedTagFilter}
                count={filteredItemsForSelectedTag.length}
              />
            </View>

            <SearchSectionHeader
              icon={<Bookmark size={15} color={theme.text} strokeWidth={2.5} />}
              label={`SIMPANAN (${filteredItemsForSelectedTag.length})`}
              textColor={theme.text}
            />
          </>
        ),
        empty: (
          <SearchEmptyCard
            title="Tidak ada simpanan"
            subtitle="Tidak ada simpanan dengan tagar ini."
            isDark={isDark}
            theme={theme}
          />
        ),
      };
    }

    return null;
  }, [
    activeTab,
    activeQuery,
    filteredItems,
    filteredCollections,
    pinnedItems,
    selectedTagFilter,
    filteredItemsForSelectedTag,
    collectionStats.itemCountByCollection,
    isDark,
    theme,
    router,
  ]);

  const showItemCollection = activeItemFlatListConfig?.showCollection ?? true;

  const renderSavedItemCard = useCallback(
    ({ item }: { item: SavedItem }) => (
      <SearchItemGridCell
        item={item}
        collection={
          showItemCollection
            ? collectionStats.collectionById.get(item.collectionId)
            : undefined
        }
        showCollection={showItemCollection}
        onOpenItem={handleOpenItem}
        onLongPressItem={handleLongPressItem}
      />
    ),
    [
      showItemCollection,
      collectionStats.collectionById,
      handleOpenItem,
      handleLongPressItem,
    ]
  );

  const renderCollectionGridCard = useCallback(
    ({ item: col }: { item: Collection }) => (
      <SearchCollectionGridCell
        collection={col}
        itemCount={collectionStats.itemCountByCollection.get(col.id) ?? 0}
        onOpenCollection={handleOpenCollection}
        onLongPressCollection={handleLongPressCollection}
      />
    ),
    [
      collectionStats.itemCountByCollection,
      handleOpenCollection,
      handleLongPressCollection,
    ]
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      <NeoHeader
        gap={12}
        leftSlot={
          <View
            style={[
              styles.inputContainer,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <Search size={18} color={theme.textSecondary} />
            <TextInput
              ref={searchInputRef}
              style={[styles.input, { color: theme.text }]}
              placeholder="Cari koleksi atau link..."
              placeholderTextColor={theme.textSecondary}
              value={query}
              onChangeText={setQuery}
            />
            {query.length > 0 && (
              <TouchableOpacity
                onPress={() => setQuery("")}
                style={styles.clearBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Hapus pencarian"
              >
                <X size={12} color="#000000" strokeWidth={3} />
              </TouchableOpacity>
            )}
          </View>
        }
        rightSlot={
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => {
              Haptics.selectionAsync();
              if (backTimerRef.current) clearTimeout(backTimerRef.current);
              backTimerRef.current = runAfterKeyboardDismiss(
                () => {
                  backTimerRef.current = null;
                  safeBack(router, "/home");
                },
                { delayMs: 110, inputRef: searchInputRef }
              );
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Batal pencarian"
          >
            <Text style={[styles.cancelBtnText, { color: theme.text }]}>Batal</Text>
          </TouchableOpacity>
        }
      />

      <SearchLibraryStatsCard
        statTabs={statTabs}
        activeTab={activeTab}
        statsGridWidth={statsGridWidth}
        indicatorOpacity={indicatorOpacity}
        indicatorX={indicatorX}
        onLayoutGrid={setStatsGridWidth}
        onPressTab={handleTabPress}
      />

      <Animated.View style={tabAnimStyle}>
        {activeItemFlatListConfig && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<SavedItem>>}
            style={styles.scrollView}
            data={activeItemFlatListConfig.data}
            numColumns={2}
            keyExtractor={keyExtractorById}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={activeItemFlatListConfig.header}
            ListEmptyComponent={activeItemFlatListConfig.empty}
            renderItem={renderSavedItemCard}
          />
        )}

        {activeTab === "Koleksi" && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<Collection>>}
            style={styles.scrollView}
            data={filteredCollections}
            numColumns={2}
            keyExtractor={keyExtractorById}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={
              <SearchSectionHeader
                icon={<Folder size={16} color={isDark ? "#8FC9FF" : "#000000"} strokeWidth={2.5} />}
                label={`SEMUA KOLEKSI (${filteredCollections.length})`}
                textColor={theme.text}
              />
            }
            ListEmptyComponent={
              <SearchEmptyCard
                icon={<Folder size={22} color="#000000" strokeWidth={2.5} />}
                iconBg="#8FC9FF"
                title="Koleksi tidak ditemukan"
                subtitle={
                  activeQuery
                    ? `Tidak ada koleksi yang cocok dengan "${activeQuery}"`
                    : "Belum ada koleksi yang dibuat."
                }
                isDark={isDark}
                theme={theme}
              />
            }
            renderItem={renderCollectionGridCard}
          />
        )}

        {!isFlatListTab && (
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          >
            {activeTab === "Ringkasan" && (
              <View>
                <SearchSectionHeader
                  icon={<Clock size={16} color={isDark ? "#F7CB54" : "#000000"} strokeWidth={2.5} />}
                  label="BARU DISIMPAN"
                  textColor={theme.text}
                />

                {items.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.horizontalScroll}
                  >
                    {items.slice(0, 4).map((x) => (
                      <View key={x.id} style={styles.horizontalItemWrap}>
                        <FigmaItemCard
                          item={x}
                          collection={collectionStats.collectionById.get(
                            x.collectionId
                          )}
                          onPress={handleOpenItem}
                        />
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <Text style={[styles.emptyPrompt, { color: theme.textMuted }]}>
                    Belum ada simpanan terbaru.
                  </Text>
                )}

                <View style={styles.searchHintMinimal}>
                  <Search size={15} color={theme.textMuted} strokeWidth={2.2} />
                  <Text style={[styles.searchHintMinimalText, { color: theme.textMuted }]}>
                    Ketik untuk mencari koleksi atau simpanan...
                  </Text>
                </View>
              </View>
            )}

            {activeTab === "Tag" && !selectedTagFilter && (
              <View>
                <SearchSectionHeader
                  icon={<Tag size={16} color={isDark ? "#D07BBF" : "#000000"} strokeWidth={2.5} />}
                  label={`TAG (${allTags.length})`}
                  textColor={theme.text}
                />

                {allTags.length === 0 ? (
                  <SearchEmptyCard
                    icon={<Tag size={22} color="#000000" strokeWidth={2.5} />}
                    iconBg="#D07BBF"
                    title="Belum ada tagar"
                    subtitle="Tambahkan tagar pada tautan untuk mengelompokkannya secara fleksibel."
                    isDark={isDark}
                    theme={theme}
                  />
                ) : (
                  <View style={styles.tagGrid}>
                    {allTags.map(([tag, count]) => (
                      <TagBadge
                        key={tag}
                        name={tag}
                        count={count}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setSelectedTagFilter(tag);
                        }}
                      />
                    ))}
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        )}
      </Animated.View>

      <QuickActionModalsHost
        folderActionTarget={actionTarget}
        onClearFolderAction={() => setActionTarget(null)}
        itemActionTarget={itemActionTarget}
        onClearItemAction={() => setItemActionTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  inputContainer: {
    flex: 1,
    height: 42,
    borderWidth: 2,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  input: {
    flex: 1,
    height: "100%",
    fontSize: 13,
    fontWeight: "600",
    paddingVertical: 0,
    ...WEB_INPUT_RESET,
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBtn: {
    height: 42,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "800",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 130,
  },
  tagFilterHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
    marginTop: 4,
  },
  tagBackSquareBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 6,
  },
  horizontalScroll: {
    flexDirection: "row",
    gap: 12,
    paddingBottom: 10,
  },
  horizontalItemWrap: {
    width: 170,
  },
  emptyPrompt: {
    fontSize: 12,
    fontStyle: "italic",
    marginBottom: 16,
  },
  searchResultBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginVertical: 12,
  },
  searchPrompt: {
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
  },
  searchHintMinimal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 18,
  },
  searchHintMinimalText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  matchedSection: {
    marginTop: 14,
  },
  collectionListRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 6,
    padding: 12,
    gap: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
    marginBottom: 10,
  },
  colRowIcon: {
    width: 38,
    height: 38,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  colRowText: {
    flex: 1,
  },
  colRowTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  colRowCount: {
    fontSize: 11,
    marginTop: 2,
  },
  flatGridRow: {
    justifyContent: "space-between",
  },
  gridHalf: {
    width: "47.5%",
    marginBottom: 18,
  },
  tagGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
});
