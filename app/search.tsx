import React, { useState, useMemo, useRef, useEffect } from "react";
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
import { THEME_LIGHT, THEME_DARK, WEB_INPUT_RESET } from "../src/constants/theme";
import { AppIcon } from "../src/components/ui/AppIcon";
import { FigmaItemCard } from "../src/components/ui/FigmaItemCard";
import { ManilaFolderCard } from "../src/components/ui/ManilaFolderCard";
import { TagBadge } from "../src/components/ui/TagBadge";
import {
  QuickActionModalsHost,
  FolderActionTarget,
  ItemActionTarget,
} from "../src/components/shared/QuickActionModalsHost";
import { resolveItemPlatform } from "../src/utils/metadataParser";
import { safeBack } from "../src/utils/navigation";

type TabType = "Ringkasan" | "Koleksi" | "Simpanan" | "Disematkan" | "Tag";
type CategoryTab = "Koleksi" | "Simpanan" | "Disematkan" | "Tag";

const CATEGORY_TABS: CategoryTab[] = ["Koleksi", "Simpanan", "Disematkan", "Tag"];

export default function SearchScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const items = useSimpanInStore((state) => state.items);
  const collections = useSimpanInStore((state) => state.collections);

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 160);
  const [activeTab, setActiveTab] = useState<TabType>("Ringkasan");
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const flatListRef = useRef<FlatList<SavedItem | Collection>>(null);
  const [statsGridWidth, setStatsGridWidth] = useState(0);

  const indicatorX = useRef(new Animated.Value(0)).current;
  const indicatorOpacity = useRef(new Animated.Value(0)).current;
  const tabContentAnim = useRef(new Animated.Value(1)).current;
  const prevTabRef = useRef<TabType>("Ringkasan");
  const useNative = Platform.OS !== "web";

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
      const idx = CATEGORY_TABS.indexOf(activeTab);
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
    tabContentAnim.setValue(0);
    Animated.timing(tabContentAnim, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: useNative,
    }).start();
  }, [activeTab, selectedTagFilter, tabContentAnim, useNative]);

  // Quick Action Modal targets on folder / item long-press
  const [actionTarget, setActionTarget] = useState<FolderActionTarget | null>(null);
  const [itemActionTarget, setItemActionTarget] = useState<ItemActionTarget | null>(null);

  const filteredItems = useMemo(() => {
    if (!debouncedQuery.trim()) return items;
    const q = debouncedQuery.toLowerCase();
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
  }, [items, debouncedQuery]);

  const filteredCollections = useMemo(() => {
    if (!debouncedQuery.trim()) return collections;
    const q = debouncedQuery.toLowerCase();
    return collections.filter((x) => x.name.toLowerCase().includes(q));
  }, [collections, debouncedQuery]);

  const pinnedItems = useMemo(() => {
    return filteredItems.filter((i) => i.isPinned);
  }, [filteredItems]);

  const allTags = useMemo(() => {
    const counts: Record<string, number> = {};
    const sourceItems = debouncedQuery.trim() ? filteredItems : items;
    sourceItems.forEach((it) => {
      it.tags.forEach((t) => {
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [items, filteredItems, debouncedQuery]);

  const filteredItemsForSelectedTag = useMemo(() => {
    if (!selectedTagFilter) return [];
    const cleanFilter = selectedTagFilter.toLowerCase().replace(/^#+/, "");
    return items.filter((item) =>
      item.tags.some((t) => t.toLowerCase().replace(/^#+/, "") === cleanFilter)
    );
  }, [items, selectedTagFilter]);

  const scrollToTop = () => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const handleTabPress = (tab: CategoryTab) => {
    Haptics.selectionAsync();
    setSelectedTagFilter(null);
    scrollToTop();
    // If the user clicks the currently active tab again, return to Ringkasan
    if (activeTab === tab) {
      setActiveTab("Ringkasan");
    } else {
      setActiveTab(tab);
    }
  };

  const handleReturnToRingkasan = () => {
    Haptics.selectionAsync();
    setSelectedTagFilter(null);
    setActiveTab("Ringkasan");
    scrollToTop();
  };

  const statTabs: {
    id: CategoryTab;
    icon: typeof Folder;
    count: number;
    label: string;
    activeFill: string;
  }[] = [
    { id: "Koleksi", icon: Folder, count: collections.length, label: "Koleksi", activeFill: "#8FC9FF" },
    { id: "Simpanan", icon: Bookmark, count: items.length, label: "Simpanan", activeFill: "#A6E3D1" },
    { id: "Disematkan", icon: Pin, count: pinnedItems.length, label: "Disematkan", activeFill: "#FF8C79" },
    { id: "Tag", icon: Tag, count: allTags.length, label: "Tag", activeFill: "#D0B7FF" },
  ];

  const renderItemCard = (item: SavedItem, showCollection = true) => (
    <View style={styles.gridHalf}>
      <FigmaItemCard
        item={item}
        showCollection={showCollection}
        onPress={() => router.push(`/link/${item.id}`)}
        onLongPress={(rect) => {
          setItemActionTarget({
            item,
            rect,
          });
        }}
      />
    </View>
  );

  const renderCollectionCard = (col: Collection) => {
    const count = items.filter((i) => i.collectionId === col.id).length;
    return (
      <View style={styles.gridHalf}>
        <ManilaFolderCard
          collection={col}
          itemCount={count}
          onPress={() => router.push(`/collection/${col.id}`)}
          onLongPress={(rect) => {
            setActionTarget({
              collection: col,
              itemCount: count,
              rect,
            });
          }}
        />
      </View>
    );
  };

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

  const activeQuery = debouncedQuery.trim();
  const isFlatListTab =
    activeTab === "Koleksi" ||
    activeTab === "Simpanan" ||
    activeTab === "Disematkan" ||
    (activeTab === "Tag" && Boolean(selectedTagFilter)) ||
    (activeTab === "Ringkasan" && activeQuery.length > 0);

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Search Top Bar matching Figma search-top */}
      <View style={[styles.searchTop, { borderBottomColor: theme.border }]}>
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
            style={[styles.input, { color: theme.text }]}
            placeholder="Cari koleksi atau link..."
            placeholderTextColor={theme.textSecondary}
            value={query}
            onChangeText={setQuery}
            autoFocus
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

        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => {
            Haptics.selectionAsync();
            safeBack(router, "/home");
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Batal pencarian"
        >
          <Text style={[styles.cancelBtnText, { color: theme.text }]}>Batal</Text>
        </TouchableOpacity>
      </View>

      {/* Fixed PUSTAKAMU Card so switching tabs never shifts or jitters the bar */}
      <View style={styles.libraryHeaderWrap}>
        <View style={styles.libraryCard}>
          <View style={styles.libraryCardTop}>
            <Text style={styles.libraryLabel}>
              PUSTAKAMU
            </Text>
          </View>

          {/* 4 Stat Columns (Zero-Layout-Shift Quarter Grid + Sliding Indicator) */}
          <View
            style={styles.statsGridRow}
            onLayout={(e) => setStatsGridWidth(e.nativeEvent.layout.width)}
          >
            {statsGridWidth > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activeTabSlider,
                  {
                    width: Math.max(0, statsGridWidth / 4 - 6),
                    opacity: indicatorOpacity,
                    transform: [{ translateX: indicatorX }],
                  },
                ]}
              />
            ) : null}

            {statTabs.map((tab, index) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              const isAdjacentToActive =
                activeTab === tab.id ||
                activeTab === statTabs[index + 1]?.id;

              return (
                <View key={tab.id} style={styles.statColWrapper}>
                  <TouchableOpacity
                    style={[
                      styles.statCol,
                      statsGridWidth === 0 && isActive && styles.statColActive,
                    ]}
                    onPress={() => handleTabPress(tab.id)}
                    activeOpacity={0.75}
                    accessibilityRole="tab"
                    accessibilityLabel={`${tab.label}: ${tab.count}`}
                    accessibilityState={{ selected: isActive }}
                  >
                    <TabIcon
                      size={20}
                      color="#000000"
                      fill={isActive ? tab.activeFill : "none"}
                      strokeWidth={2.2}
                    />
                    <Text style={styles.statNumber} maxFontSizeMultiplier={1.2}>
                      {tab.count}
                    </Text>
                    <Text
                      style={styles.statLabel}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.2}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>

                  {/* Absolute divider to avoid any flex recalculation / horizontal jitter */}
                  {index < statTabs.length - 1 && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.statDivider,
                        isAdjacentToActive && styles.statDividerHidden,
                      ]}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <Animated.View style={tabAnimStyle}>
        {activeTab === "Ringkasan" && activeQuery.length > 0 && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<SavedItem>>}
            style={styles.scrollView}
            data={filteredItems}
            numColumns={2}
            keyExtractor={(item, index) => `${item.id}-${index}`}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={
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
                      const count = items.filter((i) => i.collectionId === col.id).length;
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
            }
            ListEmptyComponent={
              filteredCollections.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={[styles.emptyTitle, { color: theme.text }]}>
                    Hasil tidak ditemukan
                  </Text>
                  <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                    Coba cari dengan kata kunci lain.
                  </Text>
                </View>
              ) : undefined
            }
            renderItem={({ item }) => renderItemCard(item, true)}
          />
        )}

        {activeTab === "Koleksi" && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<Collection>>}
            style={styles.scrollView}
            data={filteredCollections}
            numColumns={2}
            keyExtractor={(col) => col.id}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={
              <View style={styles.sectionHeaderRowWithIcon}>
                <Folder size={16} color={isDark ? "#8FC9FF" : "#000000"} strokeWidth={2.5} />
                <Text style={[styles.sectionEyebrowWithIcon, { color: theme.text }]}>
                  SEMUA KOLEKSI ({filteredCollections.length})
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: isDark ? theme.card : "#FFFFFF",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
              >
                <View style={[styles.emptyIconCircle, { backgroundColor: "#8FC9FF" }]}>
                  <Folder size={22} color="#000000" strokeWidth={2.5} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  Koleksi tidak ditemukan
                </Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                  {activeQuery
                    ? `Tidak ada koleksi yang cocok dengan "${activeQuery}"`
                    : "Belum ada koleksi yang dibuat."}
                </Text>
              </View>
            }
            renderItem={({ item }) => renderCollectionCard(item)}
          />
        )}

        {activeTab === "Simpanan" && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<SavedItem>>}
            style={styles.scrollView}
            data={filteredItems}
            numColumns={2}
            keyExtractor={(item, index) => `${item.id}-${index}`}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={
              <View style={styles.sectionHeaderRowWithIcon}>
                <Bookmark size={16} color={isDark ? "#A6E3D1" : "#000000"} strokeWidth={2.5} />
                <Text style={[styles.sectionEyebrowWithIcon, { color: theme.text }]}>
                  SEMUA SIMPANAN ({filteredItems.length})
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: isDark ? theme.card : "#FFFFFF",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
              >
                <View style={[styles.emptyIconCircle, { backgroundColor: "#A6E3D1" }]}>
                  <Bookmark size={22} color="#000000" strokeWidth={2.5} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  Link tidak ditemukan
                </Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                  {activeQuery
                    ? `Tidak ada link yang cocok dengan "${activeQuery}"`
                    : "Belum ada tautan yang disimpan."}
                </Text>
              </View>
            }
            renderItem={({ item }) => renderItemCard(item, true)}
          />
        )}

        {activeTab === "Disematkan" && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<SavedItem>>}
            style={styles.scrollView}
            data={pinnedItems}
            numColumns={2}
            keyExtractor={(item, index) => `${item.id}-${index}`}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={
              <View style={styles.sectionHeaderRowWithIcon}>
                <Pin size={16} color={isDark ? "#F7CB54" : "#000000"} strokeWidth={2.5} />
                <Text style={[styles.sectionEyebrowWithIcon, { color: theme.text }]}>
                  SIMPANAN DISEMATKAN ({pinnedItems.length})
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: isDark ? theme.card : "#FFFFFF",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
              >
                <View style={[styles.emptyIconCircle, { backgroundColor: "#F7CB54" }]}>
                  <Pin size={22} color="#000000" strokeWidth={2.5} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  Belum ada simpanan disematkan
                </Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                  {activeQuery
                    ? `Tidak ada simpanan tersemat yang cocok dengan "${activeQuery}"`
                    : "Sematkan tautan penting untuk melihatnya dengan cepat di sini."}
                </Text>
              </View>
            }
            renderItem={({ item }) => renderItemCard(item, true)}
          />
        )}

        {activeTab === "Tag" && selectedTagFilter && (
          <FlatList
            ref={flatListRef as React.RefObject<FlatList<SavedItem>>}
            style={styles.scrollView}
            data={filteredItemsForSelectedTag}
            numColumns={2}
            keyExtractor={(item, index) => `${item.id}-${index}`}
            columnWrapperStyle={styles.flatGridRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== "web"}
            ListHeaderComponent={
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

                <View style={styles.sectionHeaderRowWithIcon}>
                  <Bookmark size={15} color={theme.text} strokeWidth={2.5} />
                  <Text style={[styles.sectionEyebrowWithIcon, { color: theme.text }]}>
                    SIMPANAN ({filteredItemsForSelectedTag.length})
                  </Text>
                </View>
              </>
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  Tidak ada simpanan
                </Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                  Tidak ada simpanan dengan tagar ini.
                </Text>
              </View>
            }
            renderItem={({ item }) => renderItemCard(item, false)}
          />
        )}

        {!isFlatListTab && (
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {activeTab === "Ringkasan" && (
              <View>
                <View style={styles.sectionHeaderRowWithIcon}>
                  <Clock size={16} color={isDark ? "#F7CB54" : "#000000"} strokeWidth={2.5} />
                  <Text style={[styles.sectionEyebrowWithIcon, { color: theme.text }]}>
                    BARU DISIMPAN
                  </Text>
                </View>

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
                          onPress={() => router.push(`/link/${x.id}`)}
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
                <View style={styles.sectionHeaderRowWithIcon}>
                  <Tag size={16} color={isDark ? "#D07BBF" : "#000000"} strokeWidth={2.5} />
                  <Text style={[styles.sectionEyebrowWithIcon, { color: theme.text }]}>
                    TAG ({allTags.length})
                  </Text>
                </View>

                {allTags.length === 0 ? (
                  <View
                    style={[
                      styles.emptyCard,
                      {
                        backgroundColor: isDark ? theme.card : "#FFFFFF",
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                  >
                    <View style={[styles.emptyIconCircle, { backgroundColor: "#D07BBF" }]}>
                      <Tag size={22} color="#000000" strokeWidth={2.5} />
                    </View>
                    <Text style={[styles.emptyTitle, { color: theme.text }]}>
                      Belum ada tagar
                    </Text>
                    <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                      Tambahkan tagar pada tautan untuk mengelompokkannya secara fleksibel.
                    </Text>
                  </View>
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

      {/* Folder Quick Action Modal on Long Press */}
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
  searchTop: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 2,
    gap: 12,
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
  libraryHeaderWrap: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  libraryCard: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    padding: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
    marginBottom: 14,
  },
  libraryCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    minHeight: 30,
  },
  libraryLabel: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
    color: "#000000",
  },
  summaryBtn: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  summaryBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  statsGridRow: {
    flexDirection: "row",
    alignItems: "stretch",
    width: "100%",
    position: "relative",
  },
  activeTabSlider: {
    position: "absolute",
    top: 0,
    left: 0,
    height: 92,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    zIndex: 1,
  },
  statColWrapper: {
    width: "25%",
    flexGrow: 0,
    flexShrink: 0,
    position: "relative",
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  statCol: {
    width: "100%",
    height: 92,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: "transparent",
  },
  statColActive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    zIndex: 2,
  },
  statDivider: {
    position: "absolute",
    right: 0,
    top: 24,
    height: 44,
    width: 1,
    backgroundColor: "rgba(0, 0, 0, 0.18)",
    zIndex: 1,
  },
  statDividerHidden: {
    opacity: 0,
  },
  statNumber: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "900",
    color: "#000000",
    marginTop: 4,
    marginBottom: 2,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
  statLabel: {
    fontSize: 10.5,
    lineHeight: 15,
    fontWeight: "800",
    color: "#000000",
    textAlign: "center",
    includeFontPadding: false,
  },
  sectionHeaderRowWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
    marginTop: 6,
  },
  sectionEyebrowWithIcon: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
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
  tagPill: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 14,
    gap: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  tagName: {
    fontSize: 12,
    fontWeight: "800",
  },
  tagCountBadge: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tagCountText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#000000",
  },
  emptyCard: {
    padding: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    marginBottom: 20,
    shadowColor: "#000000",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
