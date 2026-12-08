import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import {
  Plus,
  X,
  Clipboard as ClipboardIcon,
  RefreshCw,
  Pin,
  Calendar,
  Clock,
  AlertTriangle,
  ExternalLink,
  Tag as TagIcon,
  FileText,
} from "lucide-react-native";
import { Collection } from "../../types/models";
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
  formatDeadlineDate,
  calculateReminderTimestamp,
  getDeadlineStatus,
  getQuickReminderPresets,
} from "../../utils/deadlineNumberDetector";
import { scheduleDeadlineNotification } from "../../utils/notificationManager";
import { NeoBottomSheet } from "../ui/NeoBottomSheet";
import { NeoButton } from "../ui/NeoButton";
import { LinkThumbnail } from "../ui/LinkThumbnail";
import { PlatformLogo } from "../ui/PlatformLogo";
import { TagBadge } from "../ui/TagBadge";
import { CollectionDirectoryPicker } from "./CollectionDirectoryPicker";
import { DeadlinePickerSheet } from "./DeadlinePickerSheet";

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
  }) => void;
  onRequestCreateCollection: () => void;
}

const REMINDER_TIMING_OPTIONS: Array<{
  id: "h3" | "h1" | "h0";
  label: string;
}> = [
  { id: "h3", label: "H-3" },
  { id: "h1", label: "H-1" },
  { id: "h0", label: "Hari H" },
];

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

  // Progressive disclosure drawers
  const [showTagsDrawer, setShowTagsDrawer] = useState(false);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [showReminderDrawer, setShowReminderDrawer] = useState(false);

  // Reminder state
  const [deadline, setDeadline] = useState<number | null>(null);
  const [reminderTiming, setReminderTiming] = useState<"h3" | "h1" | "h0" | "custom">("h1");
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
      setMetaNotice("Pratinjau tidak bisa dimuat otomatis, kamu bisa isi judulnya langsung.");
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
      resetAllFields();

      if (defaultCollectionId) {
        setSelectedColId(defaultCollectionId);
      } else if (collections[0]?.id) {
        setSelectedColId(collections[0].id);
      }

      if (initialUrl && initialUrl.trim()) {
        handleUrlChange(initialUrl.trim(), true);
      }
    } else {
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
    const targetId = duplicateItem.id;
    resetAllFields();
    onClose();
    router.push(`/link/${targetId}`);
  };

  const commitSave = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const cleanUrl = normalizeUrl(url);
    const parsed = parseUrlMetadata(cleanUrl);
    const finalTitle = title.trim() || parsed.inferredTitle;

    let notificationId: string | null = null;
    if (deadline && notificationsEnabled) {
      const reminderTime = calculateReminderTimestamp(deadline, reminderTiming);
      notificationId = await scheduleDeadlineNotification({
        itemId: "temp_" + Date.now(),
        title: finalTitle,
        deadlineTimestamp: deadline,
        reminderTimestamp: reminderTime,
        timing: reminderTiming,
        enabled: notificationsEnabled,
      });
    }

    onSave({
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
      deadline,
      reminderTiming: deadline ? reminderTiming : null,
      reminderNotificationId: notificationId,
    });
    onClose();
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
  const hasNotesContent = Boolean(notes.trim());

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
                <Text style={[styles.platformInlineText, { color: theme.textMuted }]}>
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
              <Text style={[styles.pasteText, { color: theme.text }]}>Tempel</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Inline Duplicate URL Warning */}
        {duplicateItem && (
          <View
            style={[
              styles.duplicateBanner,
              {
                backgroundColor: isDark ? "#2F2414" : "#FFF3CD",
                borderColor: isDark ? "#D4A017" : "#000000",
              },
            ]}
          >
            <View style={styles.duplicateHeader}>
              <AlertTriangle
                size={15}
                color={isDark ? "#F4C430" : "#8A5A00"}
                strokeWidth={2.4}
              />
              <Text
                style={[
                  styles.duplicateTitle,
                  { color: isDark ? "#F4C430" : "#5C3D00" },
                ]}
              >
                Tautan ini sudah ada di koleksi {duplicateCollectionName}
              </Text>
            </View>
            <View style={styles.duplicateFooter}>
              <Text
                style={[
                  styles.duplicateBody,
                  { color: isDark ? "#E5DEC9" : "#2D2200" },
                ]}
                numberOfLines={1}
              >
                {duplicateItem.title}
              </Text>
              <TouchableOpacity
                style={[
                  styles.duplicateViewBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: isDark ? "#D4A017" : "#000000",
                  },
                ]}
                onPress={handleOpenDuplicateItem}
                activeOpacity={0.8}
              >
                <ExternalLink size={12} color={theme.text} strokeWidth={2.3} />
                <Text style={[styles.duplicateViewBtnText, { color: theme.text }]}>
                  Buka
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 2. Unified Live Preview & Editable Title (No Duplicate Boxes) */}
        {hasUrlPreview ? (
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: theme.cardSecondary,
                borderColor: borderCol,
              },
            ]}
          >
            <LinkThumbnail
              image={imageUrl}
              tags={tags}
              symbolSize="sm"
              style={styles.previewThumb}
            />
            <View style={styles.previewBody}>
              <View style={styles.previewTopRow}>
                <Text style={[styles.previewMicroLabel, { color: theme.textMuted }]}>
                  {isFetchingMeta ? "Mengambil info tautan..." : "Judul tautan"}
                </Text>
                {isFetchableUrl(url) && (
                  <TouchableOpacity
                    style={[
                      styles.refreshMetaBtn,
                      {
                        backgroundColor: theme.surface,
                        borderColor: borderCol,
                      },
                    ]}
                    onPress={handleManualRefreshMeta}
                    disabled={isFetchingMeta}
                  >
                    {isFetchingMeta ? (
                      <ActivityIndicator size="small" color={theme.text} />
                    ) : (
                      <RefreshCw size={11} color={theme.text} />
                    )}
                    <Text style={[styles.refreshMetaText, { color: theme.text }]}>
                      {isFetchingMeta ? "Memuat" : "Segarkan"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <TextInput
                style={[styles.inlinePreviewTitleInput, { color: theme.text }]}
                placeholder="Beri judul biar gampang dicari..."
                placeholderTextColor={theme.textSecondary}
                value={title}
                onChangeText={(txt) => {
                  isTitleManualRef.current = txt.trim().length > 0;
                  setTitle(txt);
                }}
                multiline
                maxLength={160}
              />
            </View>
          </View>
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
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: isDark ? "#2E2B28" : "#FFF8DF",
                borderColor: borderCol,
              },
            ]}
          >
            <Text style={[styles.noticeText, { color: theme.text }]}>
              {metaNotice}
            </Text>
          </View>
        )}

        {/* 3. Directory Tree Folder Selector */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.label, { color: theme.text, marginBottom: 0 }]}>
              Simpan ke
            </Text>
            <TouchableOpacity onPress={onRequestCreateCollection}>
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

        {/* Smart Detected Date Suggestion */}
        {detectedDeadline && !deadline && (
          <TouchableOpacity
            style={[
              styles.detectedBox,
              {
                backgroundColor: isDark ? "#2E2B28" : "#FFF8DF",
                borderColor: borderCol,
              },
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setDeadline(detectedDeadline.dateTimestamp);
              setReminderTiming("h1");
              setShowReminderDrawer(false);
            }}
            activeOpacity={0.8}
          >
            <View style={styles.detectedLeft}>
              <Clock
                size={15}
                color={isDark ? "#F7CB54" : "#B45309"}
                strokeWidth={2.4}
              />
              <Text style={[styles.detectedTitleText, { color: theme.text }]}>
                Ada tanggal{" "}
                <Text style={styles.detectedDateBold}>
                  {detectedDeadline.formattedDate}
                </Text>{" "}
                di link ini
              </Text>
            </View>
            <View
              style={[
                styles.detectedActionBadge,
                {
                  backgroundColor: "#F7CB54",
                  borderColor: borderCol,
                },
              ]}
            >
              <Text style={styles.detectedActionText}>Ingatkan H-1</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* 4. Tactile Optional Action Pills (Progressive Disclosure) */}
        <View style={styles.sectionBlock}>
          <View style={styles.actionPillsRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                Haptics.selectionAsync();
                setIsPinned((prev) => !prev);
              }}
              accessibilityRole="button"
              accessibilityLabel="Sematkan ke atas"
              accessibilityState={{ selected: isPinned }}
              style={[
                styles.actionPill,
                {
                  backgroundColor: isPinned ? "#F7CB54" : theme.cardSecondary,
                  borderColor: isPinned ? "#000000" : borderCol,
                },
              ]}
            >
              <Pin
                size={14}
                color={isPinned ? "#000000" : theme.text}
                fill={isPinned ? "#000000" : "transparent"}
                strokeWidth={2.3}
              />
              <Text
                style={[
                  styles.actionPillText,
                  { color: isPinned ? "#000000" : theme.text },
                ]}
              >
                {isPinned ? "Disematkan" : "Sematkan"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                Haptics.selectionAsync();
                setShowTagsDrawer((prev) => !prev);
              }}
              accessibilityRole="button"
              accessibilityLabel="Tambah atau kelola tag"
              accessibilityState={{ expanded: showTagsDrawer }}
              style={[
                styles.actionPill,
                {
                  backgroundColor:
                    showTagsDrawer || tags.length > 0
                      ? isDark
                        ? "#2A3631"
                        : "#EBFBF5"
                      : theme.cardSecondary,
                  borderColor:
                    showTagsDrawer || tags.length > 0
                      ? isDark
                        ? "#56A58A"
                        : "#000000"
                      : borderCol,
                },
              ]}
            >
              <TagIcon size={14} color={theme.text} strokeWidth={2.3} />
              <Text style={[styles.actionPillText, { color: theme.text }]}>
                {tags.length > 0 ? `Tag (${tags.length})` : "Tag"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                Haptics.selectionAsync();
                setShowNotesDrawer((prev) => !prev);
              }}
              accessibilityRole="button"
              accessibilityLabel="Tambah catatan pribadi"
              accessibilityState={{ expanded: showNotesDrawer }}
              style={[
                styles.actionPill,
                {
                  backgroundColor:
                    showNotesDrawer || hasNotesContent
                      ? isDark
                        ? "#27313D"
                        : "#EAF4FF"
                      : theme.cardSecondary,
                  borderColor:
                    showNotesDrawer || hasNotesContent
                      ? isDark
                        ? "#6AA8E8"
                        : "#000000"
                      : borderCol,
                },
              ]}
            >
              <FileText size={14} color={theme.text} strokeWidth={2.3} />
              <Text style={[styles.actionPillText, { color: theme.text }]}>
                {hasNotesContent ? "Catatan ✓" : "Catatan"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                Haptics.selectionAsync();
                setShowReminderDrawer((prev) => !prev);
              }}
              accessibilityRole="button"
              accessibilityLabel="Pasang pengingat tenggat"
              accessibilityState={{ expanded: showReminderDrawer, selected: Boolean(deadline) }}
              style={[
                styles.actionPill,
                {
                  backgroundColor: deadline
                    ? "#F7CB54"
                    : showReminderDrawer
                    ? isDark
                      ? "#3A321E"
                      : "#FFF4CC"
                    : theme.cardSecondary,
                  borderColor: deadline ? "#000000" : borderCol,
                },
              ]}
            >
              <Clock
                size={14}
                color={deadline ? "#000000" : theme.text}
                strokeWidth={2.3}
              />
              <Text
                style={[
                  styles.actionPillText,
                  { color: deadline ? "#000000" : theme.text },
                ]}
              >
                {activeDeadlineStatus ? activeDeadlineStatus.badgeLabel : "Ingatkan"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Auto-suggested or user-added tags stay immediately visible & removable */}
          {tags.length > 0 && !showTagsDrawer && (
            <View style={styles.tagsWrapper}>
              {tags.map((t) => (
                <TagBadge key={t} name={t} onRemove={() => handleRemoveTag(t)} />
              ))}
            </View>
          )}

          {/* Tag Drawer */}
          {showTagsDrawer && (
            <View
              style={[
                styles.drawerCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: borderCol,
                },
              ]}
            >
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
                  placeholder="Ketik tag lalu Enter..."
                  placeholderTextColor={theme.textSecondary}
                  value={tagInput}
                  onChangeText={setTagInput}
                  onSubmitEditing={handleAddTag}
                  returnKeyType="done"
                />
                {tagInput.trim().length > 0 && (
                  <TouchableOpacity
                    style={styles.addTagBtn}
                    onPress={handleAddTag}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Tambahkan tag"
                  >
                    <Plus size={16} color="#FFFFFF" strokeWidth={3} />
                  </TouchableOpacity>
                )}
              </View>

              {tags.length > 0 && (
                <View style={styles.tagsWrapper}>
                  {tags.map((t) => (
                    <TagBadge
                      key={t}
                      name={t}
                      onRemove={() => handleRemoveTag(t)}
                    />
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Notes & Summary Drawer */}
          {showNotesDrawer && (
            <View
              style={[
                styles.drawerCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: borderCol,
                },
              ]}
            >
              <Text style={[styles.subFieldLabel, { color: theme.text }]}>
                Catatan pribadi
              </Text>
              <TextInput
                style={[
                  styles.notesInput,
                  {
                    backgroundColor: theme.cardSecondary,
                    borderColor: borderCol,
                    color: theme.text,
                  },
                ]}
                placeholder="Kenapa link ini disimpan? (mis. ide hadiah, referensi bab 2)"
                placeholderTextColor={theme.textSecondary}
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={2}
              />

              <Text
                style={[styles.subFieldLabel, { color: theme.text, marginTop: 10 }]}
              >
                Ringkasan halaman
              </Text>
              <TextInput
                style={[
                  styles.notesInput,
                  {
                    backgroundColor: theme.cardSecondary,
                    borderColor: borderCol,
                    color: theme.text,
                  },
                ]}
                placeholder="Ringkasan atau kutipan isi tautan..."
                placeholderTextColor={theme.textSecondary}
                value={description}
                onChangeText={(txt) => {
                  isDescManualRef.current = txt.trim().length > 0;
                  setDescription(txt);
                }}
                multiline
                numberOfLines={2}
              />
            </View>
          )}

          {/* Quick Inline Reminder Presets (when no deadline yet) */}
          {showReminderDrawer && !deadline && (
            <View
              style={[
                styles.drawerCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: borderCol,
                },
              ]}
            >
              <Text style={[styles.subFieldLabel, { color: theme.textMuted }]}>
                Kapan mau diingatkan?
              </Text>
              <View style={styles.quickPresetsRow}>
                {quickReminderPresets.map((preset) => (
                  <TouchableOpacity
                    key={preset.id}
                    activeOpacity={0.8}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setDeadline(preset.timestamp);
                      setReminderTiming(preset.id === "tomorrow" ? "h0" : "h1");
                    }}
                    style={[
                      styles.quickPresetChip,
                      {
                        backgroundColor: theme.cardSecondary,
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    <Text style={[styles.quickPresetText, { color: theme.text }]}>
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                ))}

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowDeadlineModal(true);
                  }}
                  style={[
                    styles.quickPresetChip,
                    {
                      backgroundColor: "#F7CB54",
                      borderColor: "#000000",
                    },
                  ]}
                >
                  <Calendar size={13} color="#000000" strokeWidth={2.4} />
                  <Text style={[styles.quickPresetText, { color: "#000000" }]}>
                    Pilih tanggal...
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Active Reminder Ticket Card */}
          {deadline && activeDeadlineStatus && (
            <View
              style={[
                styles.reminderTicket,
                {
                  backgroundColor: isDark ? "#2A2418" : "#FFF8DF",
                  borderColor: borderCol,
                },
              ]}
            >
              <View style={styles.ticketHeader}>
                <View style={styles.ticketDateGroup}>
                  <View style={styles.ticketCountdownPill}>
                    <Text style={styles.ticketCountdownText}>
                      {activeDeadlineStatus.badgeLabel}
                    </Text>
                  </View>
                  <Text style={[styles.ticketDateText, { color: theme.text }]}>
                    {formatDeadlineDate(deadline, { withDay: true })}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.removeDeadlineBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: borderCol,
                    },
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setDeadline(null);
                  }}
                  accessibilityLabel="Hapus pengingat"
                >
                  <X size={13} color={theme.textSecondary} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>

              <View
                style={[
                  styles.ticketPerforation,
                  { borderColor: isDark ? "#4A4640" : "#D5CCB8" },
                ]}
              />

              <View style={styles.ticketFooter}>
                <View style={styles.ticketTimingRow}>
                  {REMINDER_TIMING_OPTIONS.map((opt) => {
                    const active = reminderTiming === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        activeOpacity={0.8}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setReminderTiming(opt.id);
                        }}
                        style={[
                          styles.ticketTimingChip,
                          {
                            backgroundColor: active
                              ? "#F7CB54"
                              : theme.surface,
                            borderColor: active ? "#000000" : borderCol,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.ticketTimingText,
                            { color: active ? "#000000" : theme.text },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowDeadlineModal(true);
                  }}
                  style={styles.ticketCalendarLink}
                >
                  <Calendar size={12} color={theme.textMuted} strokeWidth={2.3} />
                  <Text style={[styles.ticketCalendarText, { color: theme.textMuted }]}>
                    Ubah tanggal
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Save button or Duplicate Confirmation Prompt */}
        {showDuplicateConfirm && duplicateItem ? (
          <View
            style={[
              styles.duplicateConfirmCard,
              {
                backgroundColor: isDark ? "#2F2414" : "#FFF3CD",
                borderColor: isDark ? "#D4A017" : "#000000",
              },
            ]}
          >
            <View style={styles.duplicateHeader}>
              <AlertTriangle
                size={18}
                color={isDark ? "#F4C430" : "#8A5A00"}
                strokeWidth={2.5}
              />
              <Text
                style={[
                  styles.duplicateConfirmTitle,
                  { color: isDark ? "#F4C430" : "#5C3D00" },
                ]}
              >
                Simpan salinan baru?
              </Text>
            </View>
            <Text
              style={[
                styles.duplicateConfirmBody,
                { color: isDark ? "#E5DEC9" : "#2D2200" },
              ]}
            >
              Link ini sudah tersimpan di koleksi &ldquo;{duplicateCollectionName}
              &rdquo;. Tetap buat salinan terpisah?
            </Text>
            <View style={styles.duplicateConfirmActions}>
              <NeoButton
                variant="secondary"
                size="md"
                onPress={() => setShowDuplicateConfirm(false)}
                style={styles.duplicateConfirmBtn}
              >
                Batal
              </NeoButton>
              <NeoButton
                variant="yellow"
                size="md"
                onPress={commitSave}
                style={styles.duplicateConfirmBtn}
              >
                Tetap Simpan
              </NeoButton>
            </View>
          </View>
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

      {/* Full Calendar Modal (when "Pilih tanggal..." or "Ubah tanggal" is tapped) */}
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
    flex: 1,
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
  subFieldLabel: {
    fontSize: 12,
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
  previewCard: {
    flexDirection: "row",
    borderWidth: 2,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    marginBottom: 14,
    alignItems: "flex-start",
  },
  previewThumb: {
    width: 78,
    height: 78,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
  },
  previewBody: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  previewTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  previewMicroLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  refreshMetaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  refreshMetaText: {
    fontSize: 10,
    fontWeight: "800",
  },
  inlinePreviewTitleInput: {
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 19,
    paddingVertical: 2,
    paddingHorizontal: 0,
    minHeight: 44,
    textAlignVertical: "top",
    ...WEB_INPUT_RESET,
  },
  noticeBox: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 14,
  },
  noticeText: {
    fontSize: 11.5,
    fontWeight: "600",
    lineHeight: 16,
  },
  detectedBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 2,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 12,
    gap: 8,
  },
  detectedLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  detectedTitleText: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
  detectedDateBold: {
    fontWeight: "900",
  },
  detectedActionBadge: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  detectedActionText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  actionPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  actionPillText: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  drawerCard: {
    marginTop: 10,
    borderWidth: 2,
    borderRadius: 12,
    padding: 12,
  },
  notesInput: {
    minHeight: 64,
    borderRadius: 10,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    paddingTop: 9,
    paddingBottom: 9,
    fontSize: 13.5,
    textAlignVertical: "top",
    ...WEB_INPUT_RESET,
  },
  addTagBtn: {
    backgroundColor: "#000000",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  tagsWrapper: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  quickPresetsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  quickPresetChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  quickPresetText: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  reminderTicket: {
    marginTop: 10,
    borderWidth: 2,
    borderRadius: 12,
    padding: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  ticketHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  ticketDateGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  ticketCountdownPill: {
    backgroundColor: "#F7CB54",
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  ticketCountdownText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  ticketDateText: {
    fontSize: 13,
    fontWeight: "800",
    flexShrink: 1,
  },
  removeDeadlineBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  ticketPerforation: {
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    marginVertical: 10,
  },
  ticketFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  ticketTimingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  ticketTimingChip: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  ticketTimingText: {
    fontSize: 11,
    fontWeight: "800",
  },
  ticketCalendarLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  ticketCalendarText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  duplicateBanner: {
    borderWidth: 2,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  duplicateHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 6,
  },
  duplicateTitle: {
    fontSize: 12.5,
    fontWeight: "800",
    flex: 1,
  },
  duplicateFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  duplicateBody: {
    fontSize: 11.5,
    fontWeight: "600",
    flex: 1,
  },
  duplicateViewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  duplicateViewBtnText: {
    fontSize: 11.5,
    fontWeight: "800",
  },
  duplicateConfirmCard: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
    marginBottom: 24,
  },
  duplicateConfirmTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  duplicateConfirmBody: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 12,
  },
  duplicateConfirmActions: {
    flexDirection: "row",
    gap: 10,
  },
  duplicateConfirmBtn: {
    flex: 1,
  },
  submitBtn: {
    marginTop: 8,
    marginBottom: 32,
  },
});
