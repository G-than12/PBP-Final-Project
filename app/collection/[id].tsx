import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Modal,
  Pressable,
  Dimensions,
  Animated,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ChevronLeft,
  Search,
  MoreHorizontal,
  Plus,
  X,
  Share2,
  Trash2,
  Edit3,
  Layers,
  FolderPlus,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  Pin,
  ChevronDown,
  Clock,
  History,
  ArrowDownAZ,
  Check,
  SlidersHorizontal,
} from "lucide-react-native";
import * as Linking from "expo-linking";
import * as Sharing from "expo-sharing";
import * as Clipboard from "expo-clipboard";
import { Platform } from "react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { Collection, SavedItem, SortOption } from "../../src/types/models";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../src/constants/theme";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
import { AppIcon } from "../../src/components/ui/AppIcon";
import { FigmaItemCard } from "../../src/components/ui/FigmaItemCard";
import { ManilaFolderCard } from "../../src/components/ui/ManilaFolderCard";
import { FolderQuickActionModal, FolderActionTarget } from "../../src/components/ui/FolderQuickActionModal";
import { ItemQuickActionModal, ItemActionTarget } from "../../src/components/ui/ItemQuickActionModal";
import { NeoBottomSheet } from "../../src/components/ui/NeoBottomSheet";
import { NeoConfirmModal } from "../../src/components/ui/NeoConfirmModal";
import { SaveLinkSheet } from "../../src/components/sheets/SaveLinkSheet";
import { CollectionFormSheet } from "../../src/components/sheets/CollectionFormSheet";
import { ShareCollectionSheet } from "../../src/components/sheets/ShareCollectionSheet";
import { ShareGuideModal } from "../../src/components/sheets/ShareGuideModal";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import { safeBack } from "../../src/utils/navigation";

export default function CollectionScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);
  const deleteCollection = useSimpanInStore((state) => state.deleteCollection);
  const updateCollection = useSimpanInStore((state) => state.updateCollection);
  const addCollection = useSimpanInStore((state) => state.addCollection);
  const addLink = useSimpanInStore((state) => state.addLink);
  const togglePin = useSimpanInStore((state) => state.togglePin);
  const deleteLink = useSimpanInStore((state) => state.deleteLink);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "unreviewed" | "pinned" | "deadline">("all");
  const [showSaveSheet, setShowSaveSheet] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [showEditSheet, setShowEditSheet] = useState(false);
  const [showSubSheet, setShowSubSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Sorting & filtering dropdown state
  const [sortOption, setSortOption] = useState<SortOption>("newest");
  const listAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    listAnim.setValue(0);
    Animated.spring(listAnim, {
      toValue: 1,
      tension: 82,
      friction: 8,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [id, filterType, sortOption, listAnim]);
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [sortMenuPos, setSortMenuPos] = useState({ top: 0, right: 0 });
  const sortBtnRef = useRef<View>(null);

  const [filterMenuVisible, setFilterMenuVisible] = useState(false);
  const [filterMenuPos, setFilterMenuPos] = useState({ top: 0, right: 0 });
  const filterBtnRef = useRef<View>(null);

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
  const openFilterMenu = () => openAnchoredMenu(filterBtnRef, setFilterMenuPos, setFilterMenuVisible);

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
        Alert.alert("Tautan Disalin", "URL berhasil disalin ke clipboard.");
      }
    } catch {
      await Clipboard.setStringAsync(item.url);
      Alert.alert("Tautan Disalin", "URL berhasil disalin ke clipboard.");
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

  const handleDelete = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    deleteCollection(currentCollection.id);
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

        {/* Items Section Header with count, Filter dropdown, and Sort dropdown */}
        {collectionItems.length > 0 && (
          <View style={styles.itemsSectionHead}>
            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginBottom: 0 }]}>
              SIMPANAN ({displayedItems.length})
            </Text>

            <View style={styles.sortContainer}>
              <TouchableOpacity
                ref={filterBtnRef as any}
                style={[
                  styles.sortPill,
                  styles.filterDropdownPill,
                  {
                    backgroundColor: filterType !== "all" ? "#F7CB54" : theme.surface,
                    borderColor: filterType !== "all" ? "#000000" : isDark ? "#4A4640" : "#000000",
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => {
                  Haptics.selectionAsync();
                  openFilterMenu();
                }}
              >
                <SlidersHorizontal
                  size={12}
                  color={filterType !== "all" ? "#000000" : theme.text}
                  strokeWidth={2.5}
                />
                <Text
                  style={[
                    styles.sortPillText,
                    { color: filterType !== "all" ? "#000000" : theme.text },
                  ]}
                  numberOfLines={1}
                >
                  {filterType === "all"
                    ? "Semua"
                    : filterType === "unreviewed"
                    ? "Belum Ditinjau"
                    : filterType === "pinned"
                    ? "Disematkan"
                    : "Tenggat"}
                </Text>
                <ChevronDown
                  size={13}
                  color={filterType !== "all" ? "#000000" : theme.text}
                  strokeWidth={2.5}
                />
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
        )}

        {/* Empty State vs 2-Column Grid */}
        {displayedItems.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: theme.card,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <View
              style={[
                styles.emptyIconBox,
                {
                  backgroundColor: isDark ? "#2A2723" : "#F7CB54",
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
            >
              {searchQuery.trim() ? (
                <Search size={22} color={isDark ? theme.text : "#000000"} strokeWidth={2.4} />
              ) : (
                <BookmarkPlus size={22} color={isDark ? theme.text : "#000000"} strokeWidth={2.4} />
              )}
            </View>

            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {searchQuery.trim()
                ? "Tidak ada hasil"
                : filterType === "pinned"
                ? "Belum ada sematan"
                : filterType === "unreviewed"
                ? "Semua sudah ditinjau"
                : "Belum ada tautan"}
            </Text>

            <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
              {searchQuery.trim()
                ? `Tidak ada tautan yang cocok dengan "${searchQuery}".`
                : filterType === "pinned"
                ? "Tautan yang kamu sematkan akan tampil di sini."
                : filterType === "unreviewed"
                ? "Semua tautan di folder ini sudah selesai ditinjau."
                : "Folder ini masih kosong. Simpan tautan baru atau bagikan langsung dari aplikasi lain."}
            </Text>

            {searchQuery.trim() ? (
              <TouchableOpacity
                style={[
                  styles.emptyResetBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
                onPress={() => setSearchQuery("")}
                activeOpacity={0.8}
              >
                <Text style={[styles.emptyResetBtnText, { color: theme.text }]}>
                  Hapus pencarian
                </Text>
              </TouchableOpacity>
            ) : filterType !== "all" ? (
              <TouchableOpacity
                style={[
                  styles.emptyResetBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
                onPress={() => setFilterType("all")}
                activeOpacity={0.8}
              >
                <Text style={[styles.emptyResetBtnText, { color: theme.text }]}>
                  Lihat semua
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  styles.emptyGuideBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setShowGuideModal(true);
                }}
                activeOpacity={0.85}
              >
                <BookOpen size={15} color={theme.text} strokeWidth={2.4} />
                <Text style={[styles.emptyGuideBtnText, { color: theme.text }]}>
                  Panduan Simpan
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <Animated.View
            style={[
              styles.itemGrid,
              {
                opacity: listAnim,
                transform: [
                  {
                    translateY: listAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [16, 0],
                    }),
                  },
                  {
                    scale: listAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            {displayedItems.map((item, index) => (
              <View key={`${item.id}-${index}`} style={styles.gridHalf}>
                <FigmaItemCard
                  item={item}
                  showCollection={false}
                  onPress={() => router.push(`/link/${item.id}`)}
                  onLongPress={(rect) => {
                    setItemActionTarget({
                      item,
                      rect,
                    });
                  }}
                />
              </View>
            ))}
          </Animated.View>
        )}
      </ScrollView>
      </ScreenEntrance>

      {/* Floating Action Button (FAB) */}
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

      {/* Collection Options Menu Bottom Sheet */}
      <NeoBottomSheet
        visible={showMenuSheet}
        title="Opsi Koleksi"
        onClose={() => setShowMenuSheet(false)}
      >
        <View style={styles.menuList}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setShowMenuSheet(false);
              setShowSaveSheet(true);
            }}
          >
            <View style={[styles.menuIconSquare, { backgroundColor: "#F7CB54" }]}>
              <Plus size={18} color="#000000" />
            </View>
            <View style={styles.menuItemTextCol}>
              <Text style={[styles.menuItemTitle, { color: theme.text }]}>Tambah Link</Text>
              <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                Simpan URL baru ke {currentCollection.name}
              </Text>
            </View>
          </TouchableOpacity>

          {!isSubcollection && (
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setShowMenuSheet(false);
                setShowSubSheet(true);
              }}
            >
              <View style={[styles.menuIconSquare, { backgroundColor: "#A6E3D1" }]}>
                <FolderPlus size={18} color="#000000" />
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={[styles.menuItemTitle, { color: theme.text }]}>Tambah Subkoleksi</Text>
                <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                  Buat subfolder di dalam koleksi ini
                </Text>
              </View>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setShowMenuSheet(false);
              setShowEditSheet(true);
            }}
          >
            <View style={[styles.menuIconSquare, { backgroundColor: "#8FC9FF" }]}>
              <Edit3 size={18} color="#000000" />
            </View>
            <View style={styles.menuItemTextCol}>
              <Text style={[styles.menuItemTitle, { color: theme.text }]}>Edit Koleksi</Text>
              <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                Ubah nama, warna, atau ikon
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setShowMenuSheet(false);
              setShowShareSheet(true);
            }}
          >
            <View style={[styles.menuIconSquare, { backgroundColor: "#D0B7FF" }]}>
              <Share2 size={18} color="#000000" />
            </View>
            <View style={styles.menuItemTextCol}>
              <Text style={[styles.menuItemTitle, { color: theme.text }]}>Bagikan Koleksi</Text>
              <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                Kirim daftar link ke aplikasi lain
              </Text>
            </View>
          </TouchableOpacity>

          {!currentCollection.isSystem && (
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemDanger]}
              onPress={() => {
                setShowMenuSheet(false);
                setShowDeleteConfirm(true);
              }}
            >
              <View style={[styles.menuIconSquare, { backgroundColor: "#FEE2E2" }]}>
                <Trash2 size={18} color="#EF4444" />
              </View>
              <View style={styles.menuItemTextCol}>
                <Text style={[styles.menuItemTitle, { color: "#EF4444" }]}>Hapus Koleksi</Text>
                <Text style={[styles.menuItemSub, { color: theme.textMuted }]}>
                  Hapus folder ini (link akan dipindah ke Utama)
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      </NeoBottomSheet>

      {/* Save Link Sheet */}
      <SaveLinkSheet
        visible={showSaveSheet}
        collections={collections}
        defaultCollectionId={currentCollection.id}
        onClose={() => setShowSaveSheet(false)}
        onSave={(data) => {
          addLink({ ...data, collectionId: currentCollection.id });
          setShowSaveSheet(false);
        }}
        onRequestCreateCollection={() => {
          setShowSaveSheet(false);
          setShowSubSheet(true);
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
      {targetSharingCol && (
        <ShareCollectionSheet
          visible={!!targetSharingCol}
          collection={targetSharingCol}
          items={items}
          subcollections={collections.filter((c) => c.parentId === targetSharingCol.id)}
          onClose={() => setTargetSharingCol(null)}
        />
      )}

      {/* Edit Subcollection Sheet */}
      {targetEditingCol && (
        <CollectionFormSheet
          visible={!!targetEditingCol}
          editingCollection={targetEditingCol}
          existingCollections={collections}
          onClose={() => setTargetEditingCol(null)}
          onSave={(data) => {
            updateCollection(targetEditingCol.id, data);
            setTargetEditingCol(null);
            // Jika subkoleksi dipindahkan menjadi koleksi utama, arahkan ke /home
            if (!data.parentId) {
              router.replace("/home");
            }
          }}
        />
      )}

      {/* Delete Subcollection Confirmation Modal */}
      {targetDeletingCol && (
        <NeoConfirmModal
          visible={!!targetDeletingCol}
          title={`Hapus "${targetDeletingCol.name}"?`}
          message="Subkoleksi ini akan dihapus. Semua tautan di dalamnya akan dipindahkan dengan aman ke koleksi 'Utama'."
          confirmText="Ya, Hapus"
          cancelText="Batal"
          isDestructive
          onConfirm={() => {
            if (targetDeletingCol) {
              deleteCollection(targetDeletingCol.id);
              setTargetDeletingCol(null);
            }
          }}
          onCancel={() => setTargetDeletingCol(null)}
        />
      )}

      {/* Item Quick Action Modal on Long Press */}
      <ItemQuickActionModal
        visible={!!itemActionTarget}
        target={itemActionTarget}
        onClose={() => setItemActionTarget(null)}
        onOpenLink={handleOpenLink}
        onTogglePin={(it) => togglePin(it.id)}
        onShare={handleShareItem}
        onDelete={(it) => setDeletingItem(it)}
        onOpenDetail={(it) => router.push(`/link/${it.id}`)}
      />

      {/* Delete Item Confirmation Modal */}
      {deletingItem && (
        <NeoConfirmModal
          visible={!!deletingItem}
          title={`Hapus Simpanan?`}
          message={`Apakah Anda yakin ingin menghapus "${deletingItem.title}"? Tindakan ini tidak dapat dibatalkan.`}
          confirmText="Ya, Hapus"
          cancelText="Batal"
          isDestructive
          onConfirm={() => {
            if (deletingItem) {
              deleteLink(deletingItem.id);
              setDeletingItem(null);
            }
          }}
          onCancel={() => setDeletingItem(null)}
        />
      )}

      {/* Sort Menu Modal Dropdown */}
      <Modal
        transparent
        visible={sortMenuVisible}
        animationType="fade"
        onRequestClose={() => setSortMenuVisible(false)}
      >
        <Pressable
          style={styles.sortModalOverlay}
          onPress={() => setSortMenuVisible(false)}
        />

        <View
          style={[
            styles.sortDropdownCard,
            {
              top: sortMenuPos.top,
              right: sortMenuPos.right,
              backgroundColor: theme.card,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <View
            style={[
              styles.sortDropdownHead,
              { borderBottomColor: isDark ? "#4A4640" : "#EAE6DE" },
            ]}
          >
            <Text style={[styles.sortDropdownHeadText, { color: theme.textMuted }]}>
              URUTKAN SIMPANAN
            </Text>
          </View>

          {[
            {
              id: "newest" as SortOption,
              label: "Terbaru",
              desc: "Dibuat paling baru",
              icon: <Clock size={15} color="#000000" />,
            },
            {
              id: "oldest" as SortOption,
              label: "Terlama",
              desc: "Dibuat paling awal",
              icon: <History size={15} color="#000000" />,
            },
            {
              id: "title" as SortOption,
              label: "Nama A–Z",
              desc: "Urut abjad alfabet",
              icon: <ArrowDownAZ size={15} color="#000000" />,
            },
          ].map((opt, idx, arr) => {
            const isSelected = sortOption === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.75}
                style={[
                  styles.sortDropdownRow,
                  isSelected &&
                    (isDark
                      ? styles.sortDropdownRowSelectedDark
                      : styles.sortDropdownRowSelected),
                  idx < arr.length - 1 && styles.sortDropdownRowBorder,
                  { borderBottomColor: isDark ? "#4A4640" : "#F0ECE1" },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSortOption(opt.id);
                  setSortMenuVisible(false);
                }}
              >
                <View style={styles.sortRowLeft}>
                  <View
                    style={[
                      styles.sortIconCircle,
                      isSelected
                        ? styles.sortIconCircleSelected
                        : {
                            backgroundColor: isDark ? "#33302A" : "#F5F0E8",
                            borderColor: isDark ? "#4A4640" : "#000000",
                          },
                    ]}
                  >
                    {React.cloneElement(opt.icon, {
                      color: isSelected
                        ? "#000000"
                        : isDark
                        ? "#F7CB54"
                        : "#000000",
                    })}
                  </View>
                  <View>
                    <Text
                      style={[
                        styles.sortRowLabel,
                        {
                          color: isSelected
                            ? isDark
                              ? "#F7CB54"
                              : "#000000"
                            : theme.text,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    <Text
                      style={[
                        styles.sortRowDesc,
                        {
                          color: isSelected
                            ? isDark
                              ? "#DDD6CA"
                              : "#5A544A"
                            : theme.textMuted,
                        },
                      ]}
                    >
                      {opt.desc}
                    </Text>
                  </View>
                </View>

                {isSelected && (
                  <View style={styles.sortCheckPill}>
                    <Check size={12} color="#000000" strokeWidth={3} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Modal>

      {/* Filter Menu Modal Dropdown */}
      <Modal
        transparent
        visible={filterMenuVisible}
        animationType="fade"
        onRequestClose={() => setFilterMenuVisible(false)}
      >
        <Pressable
          style={styles.sortModalOverlay}
          onPress={() => setFilterMenuVisible(false)}
        />

        <View
          style={[
            styles.sortDropdownCard,
            {
              top: filterMenuPos.top,
              right: filterMenuPos.right,
              backgroundColor: theme.card,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <View
            style={[
              styles.sortDropdownHead,
              { borderBottomColor: isDark ? "#4A4640" : "#EAE6DE" },
            ]}
          >
            <Text style={[styles.sortDropdownHeadText, { color: theme.textMuted }]}>
              FILTER SIMPANAN
            </Text>
          </View>

          {[
            {
              id: "all" as const,
              label: "Semua",
              desc: `Semua simpanan (${collectionItems.length})`,
              icon: <Layers size={15} color="#000000" />,
            },
            {
              id: "unreviewed" as const,
              label: "Belum Ditinjau",
              desc: `Perlu ditinjau (${collectionItems.filter((i) => !i.isReviewed).length})`,
              icon: <CheckCircle2 size={15} color="#000000" />,
            },
            {
              id: "pinned" as const,
              label: "Disematkan",
              desc: `Item favorit (${collectionItems.filter((i) => i.isPinned).length})`,
              icon: <Pin size={15} color="#000000" />,
            },
            ...(collectionItems.some((i) => i.deadline)
              ? [
                  {
                    id: "deadline" as const,
                    label: "Tenggat",
                    desc: `Ada pengingat (${collectionItems.filter((i) => i.deadline).length})`,
                    icon: <Clock size={15} color="#000000" />,
                  },
                ]
              : []),
          ].map((opt, idx, arr) => {
            const isSelected = filterType === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.75}
                style={[
                  styles.sortDropdownRow,
                  isSelected &&
                    (isDark
                      ? styles.sortDropdownRowSelectedDark
                      : styles.sortDropdownRowSelected),
                  idx < arr.length - 1 && styles.sortDropdownRowBorder,
                  { borderBottomColor: isDark ? "#4A4640" : "#F0ECE1" },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setFilterType(opt.id);
                  setFilterMenuVisible(false);
                }}
              >
                <View style={styles.sortRowLeft}>
                  <View
                    style={[
                      styles.sortIconCircle,
                      isSelected
                        ? styles.sortIconCircleSelected
                        : {
                            backgroundColor: isDark ? "#33302A" : "#F5F0E8",
                            borderColor: isDark ? "#4A4640" : "#000000",
                          },
                    ]}
                  >
                    {React.cloneElement(opt.icon, {
                      color: isSelected
                        ? "#000000"
                        : isDark
                        ? "#F7CB54"
                        : "#000000",
                    })}
                  </View>
                  <View>
                    <Text
                      style={[
                        styles.sortRowLabel,
                        {
                          color: isSelected
                            ? isDark
                              ? "#F7CB54"
                              : "#000000"
                            : theme.text,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    <Text
                      style={[
                        styles.sortRowDesc,
                        {
                          color: isSelected
                            ? isDark
                              ? "#DDD6CA"
                              : "#5A544A"
                            : theme.textMuted,
                        },
                      ]}
                    >
                      {opt.desc}
                    </Text>
                  </View>
                </View>

                {isSelected && (
                  <View style={styles.sortCheckPill}>
                    <Check size={12} color="#000000" strokeWidth={3} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </Modal>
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
  gridHalf: {
    width: "47.5%",
    marginBottom: 18,
  },
  emptyCard: {
    borderWidth: 2,
    borderRadius: 14,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 3.5, height: 3.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    marginTop: 8,
    marginBottom: 24,
  },
  emptyIconBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.4,
    marginBottom: 6,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 18,
    maxWidth: 290,
  },
  emptyGuideBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 2,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyGuideBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
  emptyResetBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderRadius: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  emptyResetBtnText: {
    fontSize: 12,
    fontWeight: "800",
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
  menuList: {
    paddingVertical: 8,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E1D8",
    gap: 12,
  },
  menuItemDanger: {
    borderBottomWidth: 0,
  },
  menuIconSquare: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  menuItemTextCol: {
    flex: 1,
  },
  menuItemTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  menuItemSub: {
    fontSize: 11,
    marginTop: 2,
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
  filterDropdownPill: {
    width: 144,
  },
  sortDropdownPill: {
    width: 108,
  },
  sortPillText: {
    fontSize: 11,
    fontWeight: "800",
    flex: 1,
    textAlign: "left",
  },
  sortModalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.25)",
  },
  sortDropdownCard: {
    position: "absolute",
    width: 220,
    borderRadius: 12,
    borderWidth: 2,
    padding: 6,
    ...NEO_SHADOW_SM,
    zIndex: 9999,
  },
  sortDropdownHead: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#EAE6DE",
    marginBottom: 4,
  },
  sortDropdownHeadText: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  sortDropdownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
  },
  sortDropdownRowSelected: {
    backgroundColor: "#FFF9E6",
  },
  sortDropdownRowSelectedDark: {
    backgroundColor: "#363022",
  },
  sortDropdownRowBorder: {
    borderBottomWidth: 1,
  },
  sortRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sortIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#000000",
    backgroundColor: "#F5F0E8",
    justifyContent: "center",
    alignItems: "center",
  },
  sortIconCircleSelected: {
    backgroundColor: "#F7CB54",
  },
  sortRowLabel: {
    fontSize: 12,
    fontWeight: "800",
  },
  sortRowDesc: {
    fontSize: 10,
    fontWeight: "500",
  },
  sortCheckPill: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
});
