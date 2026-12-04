import React, { useState, useMemo, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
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
import { Collection, SavedItem, SortOption } from "../src/types/models";
import { THEME_LIGHT, THEME_DARK } from "../src/constants/theme";
import { extractFirstUrl, isFetchableUrl } from "../src/utils/metadataParser";
import { SimpanInMascot } from "../src/components/ui/SimpanInMascot";
import * as Linking from "expo-linking";
import * as Sharing from "expo-sharing";
import { Alert } from "react-native";
import { ManilaFolderCard } from "../src/components/ui/ManilaFolderCard";
import { FolderQuickActionModal, FolderActionTarget } from "../src/components/ui/FolderQuickActionModal";
import { ItemQuickActionModal, ItemActionTarget } from "../src/components/ui/ItemQuickActionModal";
import { NeoConfirmModal } from "../src/components/ui/NeoConfirmModal";
import { NeoDropdownMenuModal } from "../src/components/ui/NeoDropdownMenuModal";
import {
  DetectedClipboardBanner,
  ClipboardPermissionBanner,
} from "../src/components/home/DetectedClipboardBanner";
import { HomeSpeedDialFab } from "../src/components/home/HomeSpeedDialFab";
import { SaveLinkSheet } from "../src/components/sheets/SaveLinkSheet";
import { CollectionFormSheet } from "../src/components/sheets/CollectionFormSheet";
import { ShareCollectionSheet } from "../src/components/sheets/ShareCollectionSheet";
import { useIncomingShare } from "../src/hooks/useIncomingShare";
import {
  notifyLinkCopiedToast,
  notifyLinkSavedToast,
  notifyTogglePinToast,
  performDeleteCollectionWithUndo,
  performDeleteLinkWithUndo,
} from "../src/utils/feedbackActions";

export default function HomeScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const homeTitle = useSimpanInStore((state) => state.settings.homeTitle);
  const collections = useSimpanInStore((state) => state.collections);
  const rawItems = useSimpanInStore((state) => state.items);
  const items = useMemo(() => {
    const seen = new Set<string>();
    let hasDupes = false;
    const unique = rawItems.map((it, idx) => {
      if (seen.has(it.id)) {
        hasDupes = true;
        return { ...it, id: `${it.id}_dup_${idx}` };
      }
      seen.add(it.id);
      return it;
    });
    if (hasDupes) {
      setTimeout(() => {
        useSimpanInStore.setState({ items: unique });
      }, 0);
    }
    return unique;
  }, [rawItems]);
  const sortOption = useSimpanInStore((state) => state.sortOption);
  const setSortOption = useSimpanInStore((state) => state.setSortOption);

  const addLink = useSimpanInStore((state) => state.addLink);
  const addCollection = useSimpanInStore((state) => state.addCollection);
  const updateCollection = useSimpanInStore((state) => state.updateCollection);
  const togglePin = useSimpanInStore((state) => state.togglePin);

  const [quickUrl, setQuickUrl] = useState("");

  // Count of urgent/overdue deadlines for Calendar bubble badge
  const urgentDeadlinesCount = useMemo(() => {
    const now = Date.now();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    return items.filter((it) => {
      if (!it.deadline) return false;
      return it.deadline <= now + threeDaysMs;
    }).length;
  }, [items]);

  const [showSaveSheet, setShowSaveSheet] = useState(false);
  const [saveInitialUrl, setSaveInitialUrl] = useState("");
  const [showCollectionSheet, setShowCollectionSheet] = useState(false);
  const [defaultColIdForSave, setDefaultColIdForSave] = useState<string | undefined>(undefined);
  const [isIncomingShare, setIsIncomingShare] = useState(false);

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
      void checkClipboardForUrl();
    }, [checkClipboardForUrl])
  );

  // Quick Action Modal states on folder long-press
  const [actionTarget, setActionTarget] = useState<FolderActionTarget | null>(null);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [sharingCollection, setSharingCollection] = useState<Collection | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<Collection | null>(null);

  // Quick Action Modal states on item long-press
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

  const unreviewedCount = useMemo(() => {
    return items.filter((i) => !i.isReviewed).length;
  }, [items]);

  // Collection stats
  const collectionStats = useMemo(() => {
    const counts: Record<string, number> = {};
    const subcounts: Record<string, number> = {};

    items.forEach((it) => {
      counts[it.collectionId] = (counts[it.collectionId] || 0) + 1;
    });

    collections.forEach((c) => {
      if (c.parentId) {
        subcounts[c.parentId] = (subcounts[c.parentId] || 0) + 1;
      }
    });

    return { counts, subcounts };
  }, [items, collections]);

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

  const sortButtonRef = useRef<any>(null);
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

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Figma Faithful Main Header */}
      <View style={[styles.mainHeader, { borderBottomColor: theme.border }]}>
        {/* Settings button on the left */}
        <TouchableOpacity
          activeOpacity={0.7}
          style={[
            styles.iconBtn,
            { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            router.push("/settings");
          }}
          accessibilityLabel="Pengaturan"
        >
          <Settings size={20} color={theme.text} />
        </TouchableOpacity>

        {/* Wordmark Center: Mascot small + SimpanIn */}
        <View style={styles.wordmark}>
          <SimpanInMascot size={34} />
          <Text style={[styles.wordmarkText, { color: theme.text }]}>SimpanIn</Text>
        </View>

        {/* Right buttons: Folder+ and Search */}
        <View style={styles.headerRightBtns}>
          <TouchableOpacity
            activeOpacity={0.7}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setShowCollectionSheet(true);
            }}
            accessibilityLabel="Tambah Koleksi"
          >
            <Folder size={18} color={theme.text} />
            <View style={styles.plusMiniBadge}>
              <Text style={[styles.plusMiniBadgeText, { color: theme.text }]}>+</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/search");
            }}
            accessibilityLabel="Cari"
          >
            <Search size={19} color={theme.text} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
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
            accessibilityLabel="Salin dari Papan Klip"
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

        {/* Koleksiku Grid Section */}
        <View style={styles.section}>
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
                accessibilityLabel="Buka menu urutan koleksi"
              >
                <Text style={[styles.sortPillText, { color: theme.text }]}>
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

          {/* 2-column Manila Folder Grid */}
          <Animated.View
            style={[
              styles.folderGrid,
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
            {sortedCollections.map((col, index) => {
              const count = collectionStats.counts[col.id] || 0;
              const subcount = collectionStats.subcounts[col.id] || 0;
              const fresh = items.filter(
                (i) => i.collectionId === col.id && !i.isReviewed
              ).length;

              return (
                <View key={col.id} style={styles.gridItem}>
                  <ManilaFolderCard
                    collection={col}
                    itemCount={count}
                    subcollectionCount={subcount}
                    freshCount={fresh}
                    isMain={index === 0 && (col.isSystem || col.id === "inbox")}
                    onPress={() => {
                      router.push(`/collection/${col.id}`);
                    }}
                    onLongPress={(rect) => {
                      setActionTarget({
                        collection: col,
                        itemCount: count,
                        subcollectionCount: subcount,
                        freshCount: fresh,
                        isMain: index === 0 && (col.isSystem || col.id === "inbox"),
                        rect,
                      });
                    }}
                  />
                </View>
              );
            })}
          </Animated.View>
        </View>
      </ScrollView>

      {/* Speed Dial Floating Action Button */}
      <HomeSpeedDialFab
        isDark={isDark}
        urgentDeadlinesCount={urgentDeadlinesCount}
        onOpenCalendar={() => router.push("/calendar")}
        onOpenSaveLink={() => {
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
          setShowSaveSheet(false);
          setSaveInitialUrl("");
          setIsIncomingShare(false);
          setDefaultColIdForSave(undefined);
        }}
        onSave={(data) => {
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
        }}
        onRequestCreateCollection={() => {
          setShowSaveSheet(false);
          setTimeout(() => setShowCollectionSheet(true), 200);
        }}
      />

      {/* Create / Edit Collection Sheet */}
      <CollectionFormSheet
        visible={showCollectionSheet}
        existingCollections={collections}
        onClose={() => {
          setShowCollectionSheet(false);
          if (saveInitialUrl) {
            setTimeout(() => setShowSaveSheet(true), 200);
          }
        }}
        onSave={(data) => {
          const newCol = addCollection(data);
          setShowCollectionSheet(false);
          // If we had a shared URL waiting, re-open SaveLinkSheet with this new collection pre-selected!
          if (saveInitialUrl) {
            setDefaultColIdForSave(newCol.id);
            setTimeout(() => setShowSaveSheet(true), 200);
          }
        }}
      />

      {/* Folder Quick Action Modal on Long Press */}
      <FolderQuickActionModal
        visible={!!actionTarget}
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onEdit={(col) => setEditingCollection(col)}
        onShare={(col) => setSharingCollection(col)}
        onDelete={(col) => setDeletingCollection(col)}
        onOpen={(col) => router.push(`/collection/${col.id}`)}
      />

      {/* Share Collection Sheet */}
      <ShareCollectionSheet
        visible={!!sharingCollection}
        collection={sharingCollection}
        items={items}
        subcollections={
          sharingCollection
            ? collections.filter((c) => c.parentId === sharingCollection.id)
            : []
        }
        onClose={() => setSharingCollection(null)}
      />

      {/* Edit Collection Sheet */}
      <CollectionFormSheet
        visible={!!editingCollection}
        editingCollection={editingCollection}
        existingCollections={collections}
        onClose={() => setEditingCollection(null)}
        onSave={(data) => {
          if (editingCollection) {
            updateCollection(editingCollection.id, data);
          }
          setEditingCollection(null);
        }}
      />

      {/* Delete Confirmation Modal */}
      <NeoConfirmModal
        visible={!!deletingCollection}
        title={deletingCollection ? `Hapus "${deletingCollection.name}"?` : "Hapus Koleksi?"}
        message="Koleksi ini akan dihapus. Semua tautan di dalamnya akan dipindahkan dengan aman ke koleksi 'Utama'."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDestructive
        onConfirm={() => {
          if (deletingCollection) {
            performDeleteCollectionWithUndo(deletingCollection);
            setDeletingCollection(null);
          }
        }}
        onCancel={() => setDeletingCollection(null)}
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
  mainHeader: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 2,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderWidth: 2,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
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
  section: {
    marginBottom: 24,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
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
  folderGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  gridItem: {
    width: "47.5%",
    marginBottom: 18,
  },
});
