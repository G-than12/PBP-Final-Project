import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Animated,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { openExternalLink, shareLinkItem } from "../../src/utils/linkActions";
import { ChevronLeft, Pin, Edit3, Plus } from "lucide-react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { SavedItem } from "../../src/types/models";
import { THEME_LIGHT, THEME_DARK } from "../../src/constants/theme";
import { NeoButton } from "../../src/components/ui/NeoButton";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import { useSmoothKeyboard } from "../../src/components/ui/useSmoothKeyboard";
import { NeoConfirmModal } from "../../src/components/ui/NeoConfirmModal";
import { LinkThumbnail } from "../../src/components/ui/LinkThumbnail";
import { PlatformLogo } from "../../src/components/ui/PlatformLogo";
import { TagBadge } from "../../src/components/ui/TagBadge";
import { MoveCollectionSheet } from "../../src/components/sheets/MoveCollectionSheet";
import { TagManagerSheet } from "../../src/components/sheets/TagManagerSheet";
import { DeadlinePickerSheet } from "../../src/components/sheets/DeadlinePickerSheet";
import { LinkActionsGrid } from "../../src/components/link/LinkActionsGrid";
import { LinkDeadlineSection } from "../../src/components/link/LinkDeadlineSection";
import {
  fetchUrlMetadata,
  resolveItemPlatform,
  formatItemDateTime,
  formatDisplayUrl,
  preserveFormattingDescription,
  stripSocialPlatformWrappers,
  extractSmartTitleAndDescription,
} from "../../src/utils/metadataParser";
import {
  detectDeadlineFromText,
  getDeadlineStatus,
  calculateReminderTimestamp,
} from "../../src/utils/deadlineNumberDetector";
import {
  scheduleDeadlineNotification,
  cancelDeadlineNotification,
} from "../../src/utils/notificationManager";
import { safeBack } from "../../src/utils/navigation";
import {
  dismissKeyboardSafe,
  isKeyboardCurrentlyVisible,
  runAfterKeyboardDismiss,
} from "../../src/utils/keyboard";
import { showNeoToast } from "../../src/store/useToastStore";
import { useDebouncedNoteEditor } from "../../src/hooks/useDebouncedNoteEditor";
import {
  notifyTogglePinToast,
  performDeleteLinkWithUndo,
} from "../../src/utils/feedbackActions";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function LinkDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const scrollViewRef = React.useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const titleInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const descInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const isNotesFocusedRef = useRef(false);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearKeyboardTimers = () => {
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  };

  useEffect(() => clearKeyboardTimers, []);

  const { fallbackPaddingAnim, onContainerLayout } = useSmoothKeyboard({
    enabled: true,
    edgeToEdgeBottomInset: insets.bottom,
    onKeyboardShowSettled: () => {
      if (isNotesFocusedRef.current) {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }
    },
  });

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const notificationsEnabled = useSimpanInStore(
    (state) => state.settings.notificationsEnabled
  );
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);
  const updateLink = useSimpanInStore((state) => state.updateLink);
  const togglePin = useSimpanInStore((state) => state.togglePin);
  const moveLink = useSimpanInStore((state) => state.moveLink);
  const addTag = useSimpanInStore((state) => state.addTag);
  const removeTag = useSimpanInStore((state) => state.removeTag);

  const [showMoveSheet, setShowMoveSheet] = useState(false);
  const [showTagSheet, setShowTagSheet] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showReloadConfirm, setShowReloadConfirm] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [reloadStatus, setReloadStatus] = useState<string | null>(null);

  // Inline editing state for Title
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");

  // Inline editing state for Description
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [editedDesc, setEditedDesc] = useState("");

  const [showDeadlineModal, setShowDeadlineModal] = useState(false);

  const currentItem = useMemo(() => {
    return items.find((i) => i.id === id);
  }, [items, id]);

  const {
    noteText,
    handleChangeNote,
    flushPendingNote,
    cancelPendingNote,
  } = useDebouncedNoteEditor({
    itemId: currentItem?.id,
    storedNotes: currentItem?.notes ?? "",
    onCommit: (targetId, notes) => updateLink(targetId, { notes }),
    delayMs: 450,
  });

  const deadlineStatus = useMemo(() => {
    if (!currentItem?.deadline) return null;
    return getDeadlineStatus(currentItem.deadline);
  }, [currentItem?.deadline]);

  const detectedFromContent = useMemo(() => {
    if (!currentItem || currentItem.deadline) return null;
    return detectDeadlineFromText(
      `${currentItem.title} ${currentItem.description} ${currentItem.notes} ${currentItem.url}`
    );
  }, [
    currentItem?.title,
    currentItem?.description,
    currentItem?.notes,
    currentItem?.url,
    currentItem?.deadline,
  ]);

  const handleApplyDeadline = async (
    newDeadline: number,
    newTiming: "h3" | "h1" | "h0" | "custom"
  ) => {
    if (!currentItem) return;
    if (currentItem.reminderNotificationId) {
      await cancelDeadlineNotification(currentItem.reminderNotificationId);
    }
    const reminderTime = calculateReminderTimestamp(newDeadline, newTiming);
    const notifId = notificationsEnabled
      ? await scheduleDeadlineNotification({
          itemId: currentItem.id,
          title: currentItem.title,
          deadlineTimestamp: newDeadline,
          reminderTimestamp: reminderTime,
          timing: newTiming,
          enabled: notificationsEnabled,
        })
      : null;

    updateLink(currentItem.id, {
      deadline: newDeadline,
      reminderTiming: newTiming,
      reminderNotificationId: notifId,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showNeoToast({
      message: "Pengingat tenggat disimpan",
      tone: "success",
      durationMs: 2400,
    });
  };

  const handleRemoveDeadline = async () => {
    if (!currentItem) return;
    if (currentItem.reminderNotificationId) {
      await cancelDeadlineNotification(currentItem.reminderNotificationId);
    }
    updateLink(currentItem.id, {
      deadline: null,
      reminderTiming: null,
      reminderNotificationId: null,
    });
    showNeoToast({
      message: "Pengingat tenggat dihapus",
      tone: "info",
      durationMs: 2200,
    });
  };

  const formattedDescription = useMemo(() => {
    if (!currentItem?.description) return "";
    return preserveFormattingDescription(currentItem.description);
  }, [currentItem?.description]);

  // Auto-heal dirty or collapsed descriptions & titles in the store
  React.useEffect(() => {
    if (currentItem) {
      const updates: Partial<SavedItem> = {};
      if (
        currentItem.description &&
        formattedDescription &&
        currentItem.description !== formattedDescription
      ) {
        updates.description = formattedDescription;
      }
      if (currentItem.title) {
        const stripped = stripSocialPlatformWrappers(currentItem.title);
        if (stripped.cleaned && stripped.cleaned !== currentItem.title) {
          const smart = extractSmartTitleAndDescription(
            stripped.cleaned,
            currentItem.author || stripped.author
          );
          updates.title = smart.title;
          if (stripped.author && !currentItem.author) {
            updates.author = stripped.author;
          }
        }
      }
      if (Object.keys(updates).length > 0) {
        updateLink(currentItem.id, updates);
      }
    }
  }, [
    currentItem?.id,
    currentItem?.description,
    currentItem?.title,
    formattedDescription,
    updateLink,
  ]);

  const currentCollection = useMemo(() => {
    if (!currentItem) return collections[0];
    return (
      collections.find((c) => c.id === currentItem.collectionId) || collections[0]
    );
  }, [collections, currentItem]);

  if (!currentItem) {
    return (
      <SafeAreaView
        style={[styles.container, styles.center, { backgroundColor: theme.background }]}
      >
        <Text style={[styles.notFoundText, { color: theme.textMuted }]}>
          Simpanan tidak ditemukan.
        </Text>
        <NeoButton variant="primary" size="md" onPress={() => router.replace("/home")}>
          Kembali ke Beranda
        </NeoButton>
      </SafeAreaView>
    );
  }

  const handleOpenLink = () => {
    Haptics.selectionAsync();
    void openExternalLink(currentItem.url);
  };

  const handleShare = () => {
    Haptics.selectionAsync();
    flushPendingNote();
    const itemToShare =
      noteText !== currentItem.notes
        ? { ...currentItem, notes: noteText }
        : currentItem;
    void shareLinkItem(itemToShare);
  };

  const handleDelete = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    dismissKeyboardSafe();
    cancelPendingNote();
    performDeleteLinkWithUndo(currentItem);
    safeBack(router, "/home");
  };

  const handleCancelTitleEdit = () => {
    Haptics.selectionAsync();
    clearKeyboardTimers();
    dismissTimerRef.current = runAfterKeyboardDismiss(
      () => {
        dismissTimerRef.current = null;
        setIsEditingTitle(false);
      },
      { inputRef: titleInputRef }
    );
  };

  const handleSaveTitle = () => {
    Haptics.selectionAsync();
    clearKeyboardTimers();
    const trimmed = editedTitle.trim();
    if (trimmed && trimmed !== currentItem.title) {
      updateLink(currentItem.id, { title: trimmed });
      showNeoToast({
        message: "Judul simpanan diperbarui",
        tone: "success",
        durationMs: 2200,
      });
    }
    dismissTimerRef.current = runAfterKeyboardDismiss(
      () => {
        dismissTimerRef.current = null;
        setIsEditingTitle(false);
      },
      { inputRef: titleInputRef }
    );
  };

  const handleCancelDescEdit = () => {
    Haptics.selectionAsync();
    clearKeyboardTimers();
    dismissTimerRef.current = runAfterKeyboardDismiss(
      () => {
        dismissTimerRef.current = null;
        setIsEditingDesc(false);
      },
      { inputRef: descInputRef }
    );
  };

  const handleSaveDesc = () => {
    Haptics.selectionAsync();
    clearKeyboardTimers();
    const trimmed = editedDesc.trim();
    if (trimmed !== currentItem.description) {
      updateLink(currentItem.id, { description: trimmed });
      showNeoToast({
        message: "Deskripsi diperbarui",
        tone: "success",
        durationMs: 2200,
      });
    }
    dismissTimerRef.current = runAfterKeyboardDismiss(
      () => {
        dismissTimerRef.current = null;
        setIsEditingDesc(false);
      },
      { inputRef: descInputRef }
    );
  };

  const handleReloadMetadata = async () => {
    setShowReloadConfirm(false);
    setIsReloading(true);
    setReloadStatus(null);
    try {
      const meta = await fetchUrlMetadata(currentItem.url);
      if (meta.fetchedFromRemote) {
        updateLink(currentItem.id, {
          title: meta.title || currentItem.title,
          description: meta.description || currentItem.description,
          source: meta.platform || currentItem.source,
          ...(meta.author ? { author: meta.author } : {}),
          ...(meta.image ? { image: meta.image } : {}),
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setReloadStatus("Thumbnail, judul & deskripsi berhasil diperbarui dari tautan.");
        showNeoToast({
          message: "Pratinjau tautan diperbarui",
          tone: "success",
          durationMs: 2400,
        });
      } else {
        setReloadStatus(
          meta.notice ||
            "Pratinjau otomatis tidak tersedia dari situs ini. Kamu tetap bisa edit judul/deskripsi secara manual."
        );
        showNeoToast({
          message: "Pratinjau otomatis dibatasi situs tujuan",
          tone: "info",
          durationMs: 2600,
        });
      }
    } catch {
      setReloadStatus("Gagal mengambil metadata tautan. Periksa koneksi internet.");
      showNeoToast({
        message: "Gagal memuat ulang metadata tautan",
        tone: "danger",
        durationMs: 2600,
      });
    } finally {
      setIsReloading(false);
    }
  };

  const displayUrl = formatDisplayUrl(currentItem.url);
  const formattedDateTime = formatItemDateTime(currentItem.createdAt);

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: isDark ? theme.background : "#111111" }]}>
      <StatusBar style={isFocused ? "light" : isDark ? "light" : "dark"} />
      <ScreenEntrance triggerKey={currentItem.id}>
      <Animated.View
        onLayout={onContainerLayout}
        style={[styles.container, { paddingBottom: fallbackPaddingAnim }]}
      >
      <ScrollView
        ref={scrollViewRef}
        key={isDark ? "dark" : "light"}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentContainerStyle={[
          styles.scrollContent,
          { backgroundColor: isDark ? theme.surface : "#FFFFFF" },
        ]}
        bounces={false}
      >
        {/* Top Hero Banner matching Image 2 */}
        <View style={[styles.heroWrapper, { backgroundColor: isDark ? "#141414" : "#181818" }]}>
          <LinkThumbnail
            image={currentItem.image}
            tags={currentItem.tags}
            symbolSize="lg"
            style={styles.heroThumbnail}
          />

          {/* Floating Back Button (Top Left) */}
          <TouchableOpacity
            style={[
              styles.heroBackBtn,
              {
                backgroundColor: isDark ? theme.surface : "#FFFFFF",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              dismissKeyboardSafe();
              flushPendingNote();
              safeBack(router, "/home");
            }}
            accessibilityLabel="Kembali"
          >
            <ChevronLeft size={24} color={isDark ? "#FFFFFF" : "#000000"} strokeWidth={2.5} />
          </TouchableOpacity>

          {/* Floating Pin Button (Top Right) */}
          <TouchableOpacity
            style={[
              styles.heroPinBtn,
              {
                backgroundColor: currentItem.isPinned
                  ? "#F7CB54"
                  : isDark
                  ? theme.surface
                  : "#FFFFFF",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              const wasPinned = currentItem.isPinned;
              togglePin(currentItem.id);
              notifyTogglePinToast(wasPinned);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              currentItem.isPinned ? "Lepas sematan tautan" : "Sematkan tautan"
            }
            accessibilityState={{ selected: currentItem.isPinned }}
          >
            <Pin
              size={18}
              color={currentItem.isPinned ? "#000000" : isDark ? "#FFFFFF" : "#000000"}
              fill={currentItem.isPinned ? "#000000" : "none"}
              strokeWidth={2}
            />
          </TouchableOpacity>
        </View>

        {/* Detail Sheet / Card */}
        <View
          style={[
            styles.detailSheet,
            {
              backgroundColor: isDark ? theme.surface : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
              paddingBottom: Math.max(insets.bottom, 16) + 28,
            },
          ]}
        >
          {/* Platform Row: Icon + Source */}
          <View style={styles.platformRow}>
            <PlatformLogo platform={resolveItemPlatform(currentItem.source, currentItem.url)} size={24} />
            <Text style={[styles.platformName, { color: theme.text }]}>
              {resolveItemPlatform(currentItem.source, currentItem.url)}
            </Text>
          </View>

          {/* Big Title / Highlight Text with Edit Pencil Button */}
          <View style={styles.titleSection}>
            {isEditingTitle ? (
              <View style={styles.titleEditBox}>
                <TextInput
                  ref={titleInputRef}
                  style={[
                    styles.titleInput,
                    {
                      backgroundColor: isDark ? "#1C1A17" : "#F9F7F2",
                      color: theme.text,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  value={editedTitle}
                  onChangeText={setEditedTitle}
                  multiline
                  onSubmitEditing={handleSaveTitle}
                />
                <View style={styles.editActionRow}>
                  <TouchableOpacity
                    style={[
                      styles.cancelEditBtn,
                      {
                        backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                    onPress={handleCancelTitleEdit}
                  >
                    <Text style={[styles.cancelEditBtnText, { color: theme.text }]}>Batal</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.saveEditBtn}
                    onPress={handleSaveTitle}
                  >
                    <Text style={styles.saveEditBtnText}>Simpan</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.titleDisplayRow}>
                <Text style={[styles.itemTitle, { color: theme.text }]}>{currentItem.title}</Text>
                <TouchableOpacity
                  style={[
                    styles.editPencilBtn,
                    {
                      backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    clearKeyboardTimers();
                    setEditedTitle(currentItem.title);
                    setIsEditingTitle(true);
                    focusTimerRef.current = setTimeout(() => {
                      focusTimerRef.current = null;
                      titleInputRef.current?.focus();
                    }, 50);
                  }}
                  accessibilityLabel="Edit Judul"
                >
                  <Edit3 size={18} color={theme.text} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Meta Row: [Color Box] Collection Pill + Date */}
          <View style={styles.metaRow}>
            <TouchableOpacity
              style={[
                styles.collectionPill,
                {
                  backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
              onPress={() => router.push(`/collection/${currentCollection.id}`)}
            >
              <View
                style={[
                  styles.collectionColorBox,
                  { backgroundColor: currentCollection.color || "#F7CB54" },
                ]}
              />
              <Text style={[styles.collectionPillText, { color: theme.text }]}>
                {currentCollection.name}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.metaDateText, { color: theme.textMuted }]}>{formattedDateTime}</Text>
          </View>

          <LinkActionsGrid
            displayUrl={displayUrl}
            isDark={isDark}
            isReloading={isReloading}
            reloadStatus={reloadStatus}
            onOpenLink={handleOpenLink}
            onShare={handleShare}
            onMove={() => setShowMoveSheet(true)}
            onReload={() => setShowReloadConfirm(true)}
            onDelete={() => setShowDeleteConfirm(true)}
          />

          <LinkDeadlineSection
            deadline={currentItem.deadline}
            reminderTiming={currentItem.reminderTiming}
            deadlineStatus={deadlineStatus}
            detectedFromContent={detectedFromContent}
            isDark={isDark}
            onOpenPicker={() => setShowDeadlineModal(true)}
            onRemoveDeadline={handleRemoveDeadline}
            onApplyDetected={(ts) => handleApplyDeadline(ts, "h1")}
          />

          {/* Section: DESKRIPSI (Formatted with line breaks & paragraphs) */}
          <View style={styles.detailSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>DESKRIPSI</Text>
              {!isEditingDesc && (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync();
                    clearKeyboardTimers();
                    setEditedDesc(formattedDescription || currentItem.description || "");
                    setIsEditingDesc(true);
                    focusTimerRef.current = setTimeout(() => {
                      focusTimerRef.current = null;
                      descInputRef.current?.focus();
                    }, 50);
                  }}
                  style={styles.sectionEditIconBtn}
                >
                  <Edit3 size={15} color={theme.textMuted} strokeWidth={2} />
                </TouchableOpacity>
              )}
            </View>

            {isEditingDesc ? (
              <View style={styles.descEditCol}>
                <TextInput
                  ref={descInputRef}
                  style={[
                    styles.descTextInput,
                    {
                      backgroundColor: isDark ? "#1C1A17" : "#FFFFFF",
                      color: theme.text,
                      borderColor: isDark ? "#4A4640" : "#000000",
                    },
                  ]}
                  multiline
                  value={editedDesc}
                  onChangeText={setEditedDesc}
                  placeholder="Tulis deskripsi postingan..."
                  placeholderTextColor={theme.textMuted}
                />
                <View style={styles.editActionRow}>
                  <TouchableOpacity
                    style={[
                      styles.cancelEditBtn,
                      {
                        backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
                        borderColor: isDark ? "#4A4640" : "#000000",
                      },
                    ]}
                    onPress={handleCancelDescEdit}
                  >
                    <Text style={[styles.cancelEditBtnText, { color: theme.text }]}>Batal</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.saveEditBtn}
                    onPress={handleSaveDesc}
                  >
                    <Text style={styles.saveEditBtnText}>Simpan Deskripsi</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.descBox,
                  {
                    backgroundColor: isDark ? "#1C1A17" : "#F9F7F2",
                    borderColor: isDark ? "#3F3C38" : "#000000",
                  },
                ]}
              >
                <Text style={[styles.descText, { color: theme.text }]}>
                  {formattedDescription ||
                    "Belum ada deskripsi. Ketuk ikon pensil untuk menambahkan deskripsi postingan."}
                </Text>
              </View>
            )}
          </View>

          {/* Section: TAG */}
          <View style={styles.detailSection}>
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>TAG</Text>
            <View style={styles.tagsContainer}>
              {currentItem.tags.map((tag) => (
                <TagBadge
                  key={tag}
                  name={tag}
                  onRemove={() => {
                    Haptics.selectionAsync();
                    removeTag(currentItem.id, tag);
                  }}
                />
              ))}

              <TouchableOpacity
                style={[
                  styles.addTagBtn,
                  {
                    backgroundColor: isDark ? theme.cardSecondary : "#FFFFFF",
                    borderColor: isDark ? "#4A4640" : "#000000",
                  },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  dismissKeyboardSafe();
                  setShowTagSheet(true);
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Tambah tag"
              >
                <Plus size={14} color={theme.text} strokeWidth={2.8} />
                <Text style={[styles.addTagBtnText, { color: theme.text }]}>Tambah</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section: CATATAN */}
          <View style={styles.detailSection}>
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>CATATAN PRIBADI</Text>
            <TextInput
              style={[
                styles.notesTextarea,
                {
                  backgroundColor: isDark ? "#1C1A17" : "#FFFFFF",
                  color: theme.text,
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
              multiline
              numberOfLines={4}
              placeholder="Ketuk untuk menambahkan catatan pribadi..."
              placeholderTextColor={theme.textMuted}
              value={noteText}
              onChangeText={handleChangeNote}
              onFocus={() => {
                isNotesFocusedRef.current = true;
                if (isKeyboardCurrentlyVisible()) {
                  setTimeout(() => {
                    scrollViewRef.current?.scrollToEnd({ animated: true });
                  }, 120);
                }
              }}
              onBlur={() => {
                isNotesFocusedRef.current = false;
                flushPendingNote();
              }}
            />
          </View>
        </View>
      </ScrollView>
      </Animated.View>
      </ScreenEntrance>

      {/* Move Collection Sheet */}
      <MoveCollectionSheet
        visible={showMoveSheet}
        collections={collections}
        currentCollectionId={currentItem.collectionId}
        onClose={() => setShowMoveSheet(false)}
        onMove={(newColId) => {
          moveLink(currentItem.id, newColId);
          setShowMoveSheet(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          const colName = collections.find((c) => c.id === newColId)?.name;
          showNeoToast({
            message: colName ? `Dipindah ke ${colName}` : "Koleksi diperbarui",
            tone: "success",
            durationMs: 2400,
          });
        }}
      />

      {/* Tag Manager Sheet */}
      <TagManagerSheet
        visible={showTagSheet}
        tags={currentItem.tags}
        onClose={() => setShowTagSheet(false)}
        onAddTag={(tag) => addTag(currentItem.id, tag)}
        onRemoveTag={(tag) => removeTag(currentItem.id, tag)}
      />

      {/* Deadline & Reminder Picker Sheet */}
      <DeadlinePickerSheet
        visible={showDeadlineModal}
        initialDeadline={currentItem.deadline}
        initialTiming={currentItem.reminderTiming}
        onClose={() => setShowDeadlineModal(false)}
        onApply={(d, t) => handleApplyDeadline(d, t)}
        onRemove={handleRemoveDeadline}
      />

      {/* Reload Metadata Modal */}
      <NeoConfirmModal
        visible={showReloadConfirm}
        title="Perbarui info link?"
        message="SimpanIn akan mengambil judul, thumbnail, dan deskripsi terbaru dari web. Catatan pribadimu tetap aman."
        confirmText="Perbarui"
        cancelText="Batal"
        onConfirm={handleReloadMetadata}
        onCancel={() => setShowReloadConfirm(false)}
      />

      {/* Delete Confirmation Modal */}
      <NeoConfirmModal
        visible={showDeleteConfirm}
        title="Hapus link ini?"
        message="Link yang dihapus tidak bisa dikembalikan lagi."
        confirmText="Hapus"
        cancelText="Batal"
        isDestructive
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  notFoundText: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 16,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  heroWrapper: {
    width: "100%",
    height: 320,
    backgroundColor: "#181818",
    position: "relative",
  },
  heroThumbnail: {
    width: "100%",
    height: "100%",
  },
  heroBackBtn: {
    position: "absolute",
    top: 16,
    left: 16,
    width: 44,
    height: 44,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    zIndex: 10,
  },
  heroPinBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
    zIndex: 10,
  },
  heroPinBtnActive: {
    backgroundColor: "#F7CB54",
  },
  detailSheet: {
    flex: 1,
    marginTop: -24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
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
  titleSection: {
    marginBottom: 12,
  },
  titleDisplayRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  itemTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 28,
    color: "#000000",
    letterSpacing: -0.5,
  },
  editPencilBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  titleEditBox: {
    gap: 10,
  },
  titleInput: {
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 24,
    color: "#000000",
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    padding: 10,
    backgroundColor: "#F9F7F2",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  collectionPill: {
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
  },
  collectionColorBox: {
    width: 12,
    height: 12,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  collectionPillText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#000000",
  },
  metaDateText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#666158",
  },
  detailSection: {
    marginBottom: 22,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    color: "#666158",
  },
  sectionEditIconBtn: {
    padding: 4,
  },
  descBox: {
    backgroundColor: "#F9F7F2",
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 8,
    padding: 12,
  },
  descText: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: "500",
    color: "#000000",
  },
  descEditCol: {
    gap: 8,
  },
  descTextInput: {
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    lineHeight: 22,
    backgroundColor: "#FFFFFF",
    color: "#000000",
    minHeight: 120,
    textAlignVertical: "top",
  },
  editActionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  cancelEditBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
  },
  cancelEditBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#000000",
  },
  saveEditBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#000000",
    backgroundColor: "#F7CB54",
  },
  saveEditBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  tagPill: {
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "#FFFFFF",
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#000000",
  },
  addTagBtn: {
    flexDirection: "row",
    alignItems: "center",
    height: 32,
    gap: 4,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
    marginBottom: 8,
  },
  addTagBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#000000",
  },
  notesTextarea: {
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
    fontWeight: "500",
    minHeight: 90,
    textAlignVertical: "top",
    backgroundColor: "#FFFFFF",
    color: "#000000",
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
    marginTop: 4,
  },
});
