import React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import * as Haptics from "expo-haptics";
import {
  Plus,
  X,
  Pin,
  Calendar,
  Clock,
  Tag as TagIcon,
  FileText,
} from "lucide-react-native";
import { ThemePalette, WEB_INPUT_RESET } from "../../constants/theme";
import {
  DetectedDeadline,
  DeadlineStatus,
  formatDeadlineDate,
  getQuickReminderPresets,
} from "../../utils/deadlineNumberDetector";
import { TagBadge } from "../ui/TagBadge";

const REMINDER_TIMING_OPTIONS: Array<{
  id: "h3" | "h1" | "h0";
  label: string;
}> = [
  { id: "h3", label: "H-3" },
  { id: "h1", label: "H-1" },
  { id: "h0", label: "Hari H" },
];

type QuickReminderPreset = ReturnType<typeof getQuickReminderPresets>[number];

interface SaveLinkOptionsSectionProps {
  isDark: boolean;
  theme: ThemePalette;
  borderColor: string;
  isPinned: boolean;
  tags: string[];
  tagInput: string;
  notes: string;
  description: string;
  deadline: number | null;
  reminderTiming: "h3" | "h1" | "h0" | "custom";
  detectedDeadline: DetectedDeadline | null;
  activeDeadlineStatus: DeadlineStatus | null;
  quickReminderPresets: QuickReminderPreset[];
  showTagsDrawer: boolean;
  showNotesDrawer: boolean;
  showReminderDrawer: boolean;
  onTogglePin: () => void;
  onToggleTagsDrawer: () => void;
  onToggleNotesDrawer: () => void;
  onToggleReminderDrawer: () => void;
  onChangeTagInput: (val: string) => void;
  onAddTag: () => void;
  onRemoveTag: (tag: string) => void;
  onChangeNotes: (val: string) => void;
  onChangeDescription: (val: string) => void;
  onAcceptDetectedDeadline: (timestamp: number) => void;
  onSelectQuickPreset: (timestamp: number, timing: "h0" | "h1") => void;
  onOpenDeadlineModal: () => void;
  onSelectReminderTiming: (timing: "h3" | "h1" | "h0") => void;
  onClearDeadline: () => void;
}

export function SaveLinkOptionsSection({
  isDark,
  theme,
  borderColor,
  isPinned,
  tags,
  tagInput,
  notes,
  description,
  deadline,
  reminderTiming,
  detectedDeadline,
  activeDeadlineStatus,
  quickReminderPresets,
  showTagsDrawer,
  showNotesDrawer,
  showReminderDrawer,
  onTogglePin,
  onToggleTagsDrawer,
  onToggleNotesDrawer,
  onToggleReminderDrawer,
  onChangeTagInput,
  onAddTag,
  onRemoveTag,
  onChangeNotes,
  onChangeDescription,
  onAcceptDetectedDeadline,
  onSelectQuickPreset,
  onOpenDeadlineModal,
  onSelectReminderTiming,
  onClearDeadline,
}: SaveLinkOptionsSectionProps) {
  const hasNotesContent = Boolean(notes.trim());

  return (
    <>
      {/* Smart Detected Date Suggestion */}
      {detectedDeadline && !deadline && (
        <TouchableOpacity
          style={[
            styles.detectedBox,
            {
              backgroundColor: isDark ? "#2E2B28" : "#FFF8DF",
              borderColor,
            },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            onAcceptDetectedDeadline(detectedDeadline.dateTimestamp);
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
                borderColor,
              },
            ]}
          >
            <Text style={styles.detectedActionText}>Ingatkan H-1</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Tactile Optional Action Pills (Progressive Disclosure) */}
      <View style={styles.sectionBlock}>
        <View style={styles.actionPillsRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              Haptics.selectionAsync();
              onTogglePin();
            }}
            accessibilityRole="button"
            accessibilityLabel="Sematkan ke atas"
            accessibilityState={{ selected: isPinned }}
            style={[
              styles.actionPill,
              {
                backgroundColor: isPinned ? "#F7CB54" : theme.cardSecondary,
                borderColor: isPinned ? "#000000" : borderColor,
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
              onToggleTagsDrawer();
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
                    : borderColor,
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
              onToggleNotesDrawer();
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
                    : borderColor,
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
              onToggleReminderDrawer();
            }}
            accessibilityRole="button"
            accessibilityLabel="Pasang pengingat tenggat"
            accessibilityState={{
              expanded: showReminderDrawer,
              selected: Boolean(deadline),
            }}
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
                borderColor: deadline ? "#000000" : borderColor,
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
              {activeDeadlineStatus
                ? activeDeadlineStatus.badgeLabel
                : "Ingatkan"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Auto-suggested or user-added tags stay immediately visible & removable */}
        {tags.length > 0 && !showTagsDrawer && (
          <View style={styles.tagsWrapper}>
            {tags.map((t) => (
              <TagBadge key={t} name={t} onRemove={() => onRemoveTag(t)} />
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
                borderColor,
              },
            ]}
          >
            <View
              style={[
                styles.inputRow,
                {
                  backgroundColor: theme.cardSecondary,
                  borderColor,
                },
              ]}
            >
              <TextInput
                style={[styles.inputField, { color: theme.text }]}
                placeholder="Ketik tag lalu Enter..."
                placeholderTextColor={theme.textSecondary}
                value={tagInput}
                onChangeText={onChangeTagInput}
                onSubmitEditing={onAddTag}
                returnKeyType="done"
              />
              {tagInput.trim().length > 0 && (
                <TouchableOpacity
                  style={styles.addTagBtn}
                  onPress={onAddTag}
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
                  <TagBadge key={t} name={t} onRemove={() => onRemoveTag(t)} />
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
                borderColor,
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
                  borderColor,
                  color: theme.text,
                },
              ]}
              placeholder="Kenapa link ini disimpan? (mis. ide hadiah, referensi bab 2)"
              placeholderTextColor={theme.textSecondary}
              value={notes}
              onChangeText={onChangeNotes}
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
                  borderColor,
                  color: theme.text,
                },
              ]}
              placeholder="Ringkasan atau kutipan isi tautan..."
              placeholderTextColor={theme.textSecondary}
              value={description}
              onChangeText={onChangeDescription}
              multiline
              numberOfLines={2}
            />
          </View>
        )}

        {/* Quick Inline Reminder Presets */}
        {showReminderDrawer && !deadline && (
          <View
            style={[
              styles.drawerCard,
              {
                backgroundColor: theme.surface,
                borderColor,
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
                    onSelectQuickPreset(
                      preset.timestamp,
                      preset.id === "tomorrow" ? "h0" : "h1"
                    );
                  }}
                  style={[
                    styles.quickPresetChip,
                    {
                      backgroundColor: theme.cardSecondary,
                      borderColor,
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
                  onOpenDeadlineModal();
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
                borderColor,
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
                    borderColor,
                  },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  onClearDeadline();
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
                        onSelectReminderTiming(opt.id);
                      }}
                      style={[
                        styles.ticketTimingChip,
                        {
                          backgroundColor: active ? "#F7CB54" : theme.surface,
                          borderColor: active ? "#000000" : borderColor,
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
                  onOpenDeadlineModal();
                }}
                style={styles.ticketCalendarLink}
              >
                <Calendar size={12} color={theme.textMuted} strokeWidth={2.3} />
                <Text
                  style={[styles.ticketCalendarText, { color: theme.textMuted }]}
                >
                  Ubah tanggal
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    marginBottom: 14,
  },
  subFieldLabel: {
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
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
});
