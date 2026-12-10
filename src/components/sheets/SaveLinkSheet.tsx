import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { X, Clipboard as ClipboardIcon } from "lucide-react-native";
import { Collection, SavedItem } from "../../types/models";
import { THEME_LIGHT, THEME_DARK, WEB_INPUT_RESET } from "../../constants/theme";
import { useSimpanInStore } from "../../store/useSimpanInStore";
import {
  extractFirstUrl,
  fetchUrlMetadata,
  findDuplicateItemByUrl,
  isFetchableUrl,
  normalizeUrl,
  parseUrlMetadata,
  preserveFormattingDescription,
} from "../../utils/metadataParser";
import {
  detectDeadlineFromText,
  calculateReminderTimestamp,
  getDeadlineStatus,
  getQuickReminderPresets,
} from "../../utils/deadlineNumberDetector";
import { scheduleDeadlineNotification } from "../../utils/notificationManager";
import { NeoBottomSheet } from "../ui/NeoBottomSheet";
import { dismissKeyboardSafe } from "../../utils/keyboard";
import { NeoButton } from "../ui/NeoButton";
import { PlatformLogo } from "../ui/PlatformLogo";
import { CollectionDirectoryPicker } from "./CollectionDirectoryPicker";
import { DeadlinePickerSheet } from "./DeadlinePickerSheet";
import {
  DuplicateConfirmCard,
  DuplicateWarningBanner,
  MetaNoticeBanner,
  SaveLinkPreviewCard,
} from "./SaveLinkPreviewBanner";
import { SaveLinkOptionsSection } from "./SaveLinkOptionsSection";

interface SaveLinkSheetProps {
  visible: boolean;
  collections: Collection[];
  initialUrl?: string;
  defaultCollectionId?: string;
  onClose: () => void;
  onSave: (data: {
    url: string;
    title: string;
    description?: string;
    source?: string;
    collectionId: string;
    isPinned: boolean;
    notes?: string;
    tags?: string[];
    image?: string;
    author?: string;
    deadline?: number | null;
    reminderTiming?: "h3" | "h1" | "h0" | "custom" | null;
    reminderNotificationId?: string | null;
  }) => SavedItem | void;
  onRequestCreateCollection: () => void;
}

export function SaveLinkSheet({
  visible,
  collections,
  initialUrl = "",
  defaultCollectionId,
  onClose,
  onSave,
  onRequestCreateCollection,
}: SaveLinkSheetProps) {
  const router = useRouter();
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const autoExtractMetadata = useSimpanInStore(
    (state) => state.settings.autoExtractMetadata
  );
  const notificationsEnabled = useSimpanInStore(
    (state) => state.settings.notificationsEnabled
  );
  const items = useSimpanInStore((state) => state.items);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;
  const borderCol = isDark ? "#4A4640" : "#000000";

  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [selectedColId, setSelectedColId] = useState(
    defaultCollectionId || collections[0]?.id || "inbox"
  );
  const [isPinned, setIsPinned] = useState(false);
  const [notes, setNotes] = useState("");
  const [author, setAuthor] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [detectedPlatform, setDetectedPlatform] = useState("Web");
  const [isFetchingMeta, setIsFetchingMeta] = useState(false);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);
  const [showDuplicateConfirm, setShowDuplicateConfirm] = useState(false);

  const [showTagsDrawer, setShowTagsDrawer] = useState(false);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [showReminderDrawer, setShowReminderDrawer] = useState(false);

  const [deadline, setDeadline] = useState<number | null>(null);
  const [reminderTiming, setReminderTiming] = useState<
    "h3" | "h1" | "h0" | "custom"
  >("h1");
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);

  const detectedDeadline = useMemo(() => {
    if (deadline) return null;
    const combined = `${title}\n${description}\n${notes}\n${url}`.trim();
    if (combined.length < 3) return null;
    return detectDeadlineFromText(combined);
  }, [deadline, title, description, notes, url]);

  const quickReminderPresets = useMemo(
    () => (visible ? getQuickReminderPresets() : []),
    [visible]
  );

  const activeDeadlineStatus = useMemo(
    () => (deadline ? getDeadlineStatus(deadline) : null),
    [deadline]
  );

  const isTitleManualRef = useRef(false);
  const isDescManualRef = useRef(false);
  const isImageManualRef = useRef(false);
  const isTagsManualRef = useRef(false);
  const fetchRequestIdRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suspendedForCollectionCreateRef = useRef(false);
  const isSavingRef = useRef(false);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const clearPendingFetch = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  };

  const runMetadataFetch = async (targetUrl: string) => {
    const cleanTarget = extractFirstUrl(targetUrl);
    if (!isFetchableUrl(cleanTarget)) return;

    const reqId = ++fetchRequestIdRef.current;
    setIsFetchingMeta(true);
    setMetaNotice(null);

    try {
      const meta = await fetchUrlMetadata(cleanTarget);
      if (reqId !== fetchRequestIdRef.current) return;

      setDetectedPlatform(meta.platform);
      if (meta.author) {
        setAuthor(meta.author);
      }
      if (!isTitleManualRef.current) {
        setTitle(meta.title);
      }
      if (!isDescManualRef.current) {
        setDescription(meta.description);
      }
      if (!isImageManualRef.current) {
        setImageUrl(meta.image || "");
      }
      if (!isTagsManualRef.current && meta.suggestedTags.length > 0) {
        setTags(meta.suggestedTags);
      }
      setMetaNotice(meta.notice || null);
    } catch {
      if (reqId !== fetchRequestIdRef.current) return;
      setMetaNotice(
        "Pratinjau tidak bisa dimuat otomatis, kamu bisa isi judulnya langsung."
      );
    } finally {
      if (reqId === fetchRequestIdRef.current) {
        setIsFetchingMeta(false);
      }
    }
  };

  const handleUrlChange = (newUrl: string, immediate = false) => {
    setUrl(newUrl);
    setShowDuplicateConfirm(false);
    clearPendingFetch();

    const trimmed = newUrl.trim();
    if (trimmed.length <= 4) return;

    const parsed = parseUrlMetadata(trimmed);
    setDetectedPlatform(parsed.platform);

    if (!isTitleManualRef.current) {
      setTitle(parsed.inferredTitle);
    }
    if (!isDescManualRef.current) {
      setDescription(parsed.inferredDescription);
    }
    if (!isImageManualRef.current) {
      setImageUrl("");
    }
    if (!isTagsManualRef.current && parsed.suggestedTags.length > 0) {
      setTags(parsed.suggestedTags);
    }

    if (autoExtractMetadata && isFetchableUrl(trimmed)) {
      if (immediate) {
        runMetadataFetch(trimmed);
      } else {
        debounceTimerRef.current = setTimeout(() => {
          runMetadataFetch(trimmed);
        }, 450);
      }
    }
  };

  const resetAllFields = () => {
    clearPendingFetch();
    fetchRequestIdRef.current += 1;
    setUrl("");
    setTitle("");
    setDescription("");
    setAuthor("");
    setImageUrl("");
    setNotes("");
    setTags([]);
    setTagInput("");
    setIsPinned(false);
    setDeadline(null);
    setReminderTiming("h1");
    setShowDeadlineModal(false);
    setShowTagsDrawer(false);
    setShowNotesDrawer(false);
    setShowReminderDrawer(false);
    setDetectedPlatform("Web");
    setIsFetchingMeta(false);
    setMetaNotice(null);
    setShowDuplicateConfirm(false);
    isTitleManualRef.current = false;
    isDescManualRef.current = false;
    isImageManualRef.current = false;
    isTagsManualRef.current = false;
  };

  useEffect(() => {
    if (closeResetTimerRef.current) {
      clearTimeout(closeResetTimerRef.current);
      closeResetTimerRef.current = null;
    }

    if (visible) {
      isSavingRef.current = false;
      if (suspendedForCollectionCreateRef.current) {
        suspendedForCollectionCreateRef.current = false;
        if (defaultCollectionId) {
          setSelectedColId(defaultCollectionId);
        }
      } else {
        resetAllFields();

        if (defaultCollectionId) {
          setSelectedColId(defaultCollectionId);
        } else if (collections[0]?.id) {
          setSelectedColId(collections[0].id);
        }

        if (initialUrl && initialUrl.trim()) {
          handleUrlChange(initialUrl.trim(), true);
        }
      }
    } else if (!suspendedForCollectionCreateRef.current) {
      closeResetTimerRef.current = setTimeout(() => {
        resetAllFields();
      }, 240);
    }

    return () => {
      clearPendingFetch();
      if (closeResetTimerRef.current) {
        clearTimeout(closeResetTimerRef.current);
        closeResetTimerRef.current = null;
      }
    };
  }, [visible, initialUrl, defaultCollectionId]);

  const handlePaste = async () => {
    Haptics.selectionAsync();
    try {
      const text = await Clipboard.getStringAsync();
      if (text) {
        const extracted = extractFirstUrl(text);
        isTitleManualRef.current = false;
        isDescManualRef.current = false;
        isImageManualRef.current = false;
        isTagsManualRef.current = false;
        handleUrlChange(extracted || text, true);
      }
    } catch {
      // ignore clipboard error
    }
  };

  const handleManualRefreshMeta = () => {
    if (!isFetchableUrl(url)) return;
    Haptics.selectionAsync();
    isTitleManualRef.current = false;
    isDescManualRef.current = false;
    isImageManualRef.current = false;
    runMetadataFetch(url);
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#/, "");
    if (clean && !tags.includes(clean)) {
      isTagsManualRef.current = true;
      setTags([...tags, clean]);
      setTagInput("");
    }
  };

  const handleRemoveTag = (tag: string) => {
    isTagsManualRef.current = true;
    setTags(tags.filter((t) => t !== tag));
  };

  const duplicateItem = useMemo(
    () => findDuplicateItemByUrl(items, url),
    [items, url]
  );

  const duplicateCollectionName = useMemo(() => {
    if (!duplicateItem) return "";
    return (
      collections.find((c) => c.id === duplicateItem.collectionId)?.name ||
      "Koleksi"
    );
  }, [collections, duplicateItem]);

  const handleOpenDuplicateItem = () => {
    if (!duplicateItem) return;
    Haptics.selectionAsync();
    dismissKeyboardSafe();
    const targetId = duplicateItem.id;
    resetAllFields();
    onClose();
    router.push(`/link/${targetId}`);
  };

  const handleRequestCreateCollection = () => {
    Haptics.selectionAsync();
    dismissKeyboardSafe();
    suspendedForCollectionCreateRef.current = true;
    onRequestCreateCollection();
  };

  const commitSave = async () => {
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    dismissKeyboardSafe();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const cleanUrl = normalizeUrl(url);
    const parsed = parseUrlMetadata(cleanUrl);
    const finalTitle = title.trim() || parsed.inferredTitle;
    const savedDeadline = deadline;
    const savedTiming = reminderTiming;
    const shouldScheduleNotif = Boolean(savedDeadline && notificationsEnabled);

    suspendedForCollectionCreateRef.current = false;
    const createdItem = onSave({
      url: cleanUrl,
      title: finalTitle,
      description:
        preserveFormattingDescription(description.trim()) ||
        parsed.inferredDescription,
      source: detectedPlatform,
      author: author.trim() || undefined,
      collectionId: selectedColId,
      isPinned,
      notes: notes.trim(),
      tags,
      image: imageUrl.trim() || undefined,
      deadline: savedDeadline,
      reminderTiming: savedDeadline ? savedTiming : null,
      reminderNotificationId: null,
    });
    onClose();

    if (shouldScheduleNotif && createdItem?.id && savedDeadline) {
      const reminderTime = calculateReminderTimestamp(savedDeadline, savedTiming);
      void scheduleDeadlineNotification({
        itemId: createdItem.id,
        title: createdItem.title,
        deadlineTimestamp: savedDeadline,
        reminderTimestamp: reminderTime,
        timing: savedTiming,
        enabled: true,
      })
        .then((notifId) => {
          if (notifId) {
            useSimpanInStore
              .getState()
              .setLocalReminderNotificationIds([
                { id: createdItem.id, reminderNotificationId: notifId },
              ]);
          }
        })
        .catch(() => {});
    }
  };

  const handleSave = async () => {
    if (!url.trim()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setMetaNotice("Tempel atau tulis dulu tautan yang mau disimpan.");
      return;
    }

    if (duplicateItem && !showDuplicateConfirm) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setShowDuplicateConfirm(true);
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 60);
      return;
    }

    await commitSave();
  };

  const selectedCol =
    collections.find((c) => c.id === selectedColId) || collections[0];
  const hasUrlPreview = url.trim().length > 4;

  return (
    <NeoBottomSheet
      key={isDark ? "dark" : "light"}
      visible={visible}
      title="Simpan Tautan"
      onClose={onClose}
    >
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      >
        {/* 1. URL Input */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.label, { color: theme.text, marginBottom: 0 }]}>
              Tautan
            </Text>
            {hasUrlPreview && (
              <View style={styles.platformInlineBadge}>
                <PlatformLogo platform={detectedPlatform} size={13} />
                <Text
                  style={[styles.platformInlineText, { color: theme.textMuted }]}
                >
                  {detectedPlatform}
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.inputRow,
              {
                backgroundColor: theme.cardSecondary,
                borderColor: borderCol,
              },
            ]}
          >
            <TextInput
              style={[styles.inputField, { color: theme.text }]}
              placeholder="Tempel atau ketik link (https://...)"
              placeholderTextColor={theme.textSecondary}
              value={url}
              onChangeText={(val) => handleUrlChange(val, false)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            {url.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  resetAllFields();
                }}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                style={styles.clearUrlBtn}
                accessibilityLabel="Bersihkan tautan"
              >
                <X size={15} color={theme.textMuted} strokeWidth={2.5} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[
                styles.pasteBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: borderCol,
                },
              ]}
              onPress={handlePaste}
            >
              <ClipboardIcon size={13} color={theme.text} />
              <Text style={[styles.pasteText, { color: theme.text }]}>
                Tempel
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {duplicateItem && (
          <DuplicateWarningBanner
            duplicateItem={duplicateItem}
            collectionName={duplicateCollectionName}
            isDark={isDark}
            theme={theme}
            onOpenItem={handleOpenDuplicateItem}
          />
        )}

        {/* 2. Unified Live Preview & Editable Title */}
        {hasUrlPreview ? (
          <SaveLinkPreviewCard
            url={url}
            title={title}
            imageUrl={imageUrl}
            tags={tags}
            isFetchingMeta={isFetchingMeta}
            theme={theme}
            borderColor={borderCol}
            onChangeTitle={(txt) => {
              isTitleManualRef.current = txt.trim().length > 0;
              setTitle(txt);
            }}
            onRefreshMeta={handleManualRefreshMeta}
          />
        ) : (
          <View style={styles.sectionBlock}>
            <Text style={[styles.label, { color: theme.text }]}>Judul</Text>
            <TextInput
              style={[
                styles.singleInput,
                {
                  backgroundColor: theme.cardSecondary,
                  borderColor: borderCol,
                  color: theme.text,
                },
              ]}
              placeholder="Boleh dikosongkan, nanti terisi dari link"
              placeholderTextColor={theme.textSecondary}
              value={title}
              onChangeText={(txt) => {
                isTitleManualRef.current = txt.trim().length > 0;
                setTitle(txt);
              }}
            />
          </View>
        )}

        {metaNotice && (
          <MetaNoticeBanner
            notice={metaNotice}
            isDark={isDark}
            theme={theme}
            borderColor={borderCol}
          />
        )}

        {/* 3. Directory Tree Folder Selector */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.label, { color: theme.text, marginBottom: 0 }]}>
              Simpan ke
            </Text>
            <TouchableOpacity onPress={handleRequestCreateCollection}>
              <Text style={styles.newColText}>+ Koleksi baru</Text>
            </TouchableOpacity>
          </View>

          <CollectionDirectoryPicker
            collections={collections}
            selectedId={selectedColId}
            onSelect={setSelectedColId}
            isDark={isDark}
            mode="collapsible"
          />
        </View>

        {/* 4. Options: Pin, Tags, Notes, Reminders */}
        <SaveLinkOptionsSection
          isDark={isDark}
          theme={theme}
          borderColor={borderCol}
          isPinned={isPinned}
          tags={tags}
          tagInput={tagInput}
          notes={notes}
          description={description}
          deadline={deadline}
          reminderTiming={reminderTiming}
          detectedDeadline={detectedDeadline}
          activeDeadlineStatus={activeDeadlineStatus}
          quickReminderPresets={quickReminderPresets}
          showTagsDrawer={showTagsDrawer}
          showNotesDrawer={showNotesDrawer}
          showReminderDrawer={showReminderDrawer}
          onTogglePin={() => setIsPinned((prev) => !prev)}
          onToggleTagsDrawer={() => setShowTagsDrawer((prev) => !prev)}
          onToggleNotesDrawer={() => setShowNotesDrawer((prev) => !prev)}
          onToggleReminderDrawer={() => setShowReminderDrawer((prev) => !prev)}
          onChangeTagInput={setTagInput}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onChangeNotes={setNotes}
          onChangeDescription={(txt) => {
            isDescManualRef.current = txt.trim().length > 0;
            setDescription(txt);
          }}
          onAcceptDetectedDeadline={(timestamp) => {
            setDeadline(timestamp);
            setReminderTiming("h1");
            setShowReminderDrawer(false);
          }}
          onSelectQuickPreset={(timestamp, timing) => {
            setDeadline(timestamp);
            setReminderTiming(timing);
          }}
          onOpenDeadlineModal={() => setShowDeadlineModal(true)}
          onSelectReminderTiming={setReminderTiming}
          onClearDeadline={() => setDeadline(null)}
        />

        {showDuplicateConfirm && duplicateItem ? (
          <DuplicateConfirmCard
            collectionName={duplicateCollectionName}
            isDark={isDark}
            onCancel={() => setShowDuplicateConfirm(false)}
            onConfirmSave={commitSave}
          />
        ) : (
          <NeoButton
            variant="yellow"
            size="lg"
            onPress={handleSave}
            style={styles.submitBtn}
          >
            {url.trim()
              ? `Simpan ke "${selectedCol?.name || "Utama"}"`
              : "Simpan Tautan"}
          </NeoButton>
        )}
      </ScrollView>

      <DeadlinePickerSheet
        visible={showDeadlineModal}
        initialDeadline={deadline}
        initialTiming={reminderTiming}
        onClose={() => setShowDeadlineModal(false)}
        onApply={(d, t) => {
          setDeadline(d);
          setReminderTiming(t);
        }}
        onRemove={() => setDeadline(null)}
      />
    </NeoBottomSheet>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 8,
  },
  sectionBlock: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 6,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  platformInlineBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  platformInlineText: {
    fontSize: 11.5,
    fontWeight: "800",
  },
  newColText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#E1306C",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 12,
    gap: 6,
  },
  inputField: {
    flex: 1,
    height: 44,
    fontSize: 14,
    ...WEB_INPUT_RESET,
  },
  clearUrlBtn: {
    padding: 4,
  },
  pasteBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1.5,
    gap: 4,
  },
  pasteText: {
    fontSize: 12,
    fontWeight: "800",
  },
  singleInput: {
    height: 44,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 12,
    fontSize: 14,
    ...WEB_INPUT_RESET,
  },
  submitBtn: {
    marginTop: 8,
    marginBottom: 32,
  },
});
