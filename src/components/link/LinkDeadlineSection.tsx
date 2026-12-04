import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { Clock, Bell, Calendar } from "lucide-react-native";
import { THEME_LIGHT, THEME_DARK } from "../../constants/theme";
import {
  DeadlineStatus,
  DetectedDeadline,
  formatDeadlineFullDate,
  getReminderTimingLabel,
} from "../../utils/deadlineNumberDetector";

interface LinkDeadlineSectionProps {
  deadline?: number | null;
  reminderTiming?: "h3" | "h1" | "h0" | "custom" | null;
  deadlineStatus: DeadlineStatus | null;
  detectedFromContent: DetectedDeadline | null;
  isDark: boolean;
  onOpenPicker: () => void;
  onRemoveDeadline: () => void;
  onApplyDetected: (timestamp: number) => void;
}

export function LinkDeadlineSection({
  deadline,
  reminderTiming,
  deadlineStatus,
  detectedFromContent,
  isDark,
  onOpenPicker,
  onRemoveDeadline,
  onApplyDetected,
}: LinkDeadlineSectionProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <View style={styles.detailSection}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          PENGINGAT TENGGAT
        </Text>
      </View>

      {deadline && deadlineStatus ? (
        <View
          style={[
            styles.deadlineContainer,
            {
              backgroundColor: theme.cardSecondary,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
        >
          <View style={styles.deadlineContainerTop}>
            <View style={styles.deadlineInfoLeft}>
              <View
                style={[
                  styles.deadlineStatusBadge,
                  deadlineStatus.urgency === "urgent" && styles.badgeUrgent,
                  deadlineStatus.urgency === "warning" && styles.badgeWarning,
                ]}
              >
                <Clock size={11} color="#000000" strokeWidth={2.6} />
                <Text style={styles.deadlineStatusBadgeText}>
                  {deadlineStatus.label}
                </Text>
              </View>
              <Text style={[styles.deadlineDateMain, { color: theme.text }]}>
                {formatDeadlineFullDate(deadline)}
              </Text>
            </View>
          </View>

          <View style={styles.deadlineTimingRow}>
            <Bell size={13} color={theme.textSecondary} strokeWidth={2.2} />
            <Text style={[styles.deadlineTimingText, { color: theme.textSecondary }]}>
              Notifikasi: {getReminderTimingLabel(reminderTiming)}
            </Text>
          </View>

          <View style={styles.deadlineActionRow}>
            <TouchableOpacity
              style={[
                styles.deadlineEditBtn,
                {
                  backgroundColor: "#F7CB54",
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                onOpenPicker();
              }}
            >
              <Text style={styles.deadlineEditBtnText}>Ubah Pengingat</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.deadlineRemoveBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: isDark ? "#4A4640" : "#000000",
                },
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                onRemoveDeadline();
              }}
            >
              <Text style={styles.deadlineRemoveBtnText}>Hapus</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : detectedFromContent ? (
        <TouchableOpacity
          style={[
            styles.detectedDeadlineCard,
            {
              backgroundColor: isDark ? "#2E2818" : "#FFF8DF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            onApplyDetected(detectedFromContent.dateTimestamp);
          }}
          activeOpacity={0.85}
        >
          <View style={styles.detectedCardLeft}>
            <Clock
              size={16}
              color={isDark ? "#F7CB54" : "#B45309"}
              strokeWidth={2.4}
            />
            <View style={styles.detectedCardTextCol}>
              <Text style={[styles.detectedCardTitle, { color: theme.text }]}>
                Tenggat Terdeteksi: {detectedFromContent.formattedDate}
              </Text>
              <Text style={[styles.detectedCardSub, { color: theme.textSecondary }]}>
                Ditemukan pada teks simpanan. Ketuk untuk pasang pengingat.
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.detectedCardBtn,
              {
                backgroundColor: "#F7CB54",
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
          >
            <Text style={styles.detectedCardBtnText}>Pasang</Text>
          </View>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={[
            styles.addDeadlineCardEmpty,
            {
              backgroundColor: theme.cardSecondary,
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            onOpenPicker();
          }}
          activeOpacity={0.8}
        >
          <Calendar size={18} color={theme.text} strokeWidth={2.2} />
          <View style={styles.addDeadlineEmptyTextCol}>
            <Text style={[styles.addDeadlineEmptyTitle, { color: theme.text }]}>
              Pasang Pengingat Tenggat
            </Text>
            <Text style={[styles.addDeadlineEmptySub, { color: theme.textSecondary }]}>
              Cocok untuk lomba, beasiswa, tugas, atau promo.
            </Text>
          </View>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
  deadlineContainer: {
    borderWidth: 2,
    borderRadius: 8,
    padding: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 2.5, height: 2.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  deadlineContainerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  deadlineInfoLeft: {
    flex: 1,
  },
  deadlineStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    backgroundColor: "#E2E8F0",
    borderWidth: 1.5,
    borderColor: "#000000",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 6,
  },
  badgeUrgent: {
    backgroundColor: "#FF6B6B",
  },
  badgeWarning: {
    backgroundColor: "#F7CB54",
  },
  deadlineStatusBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#000000",
  },
  deadlineDateMain: {
    fontSize: 15,
    fontWeight: "800",
  },
  deadlineTimingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
  },
  deadlineTimingText: {
    fontSize: 12,
    fontWeight: "600",
  },
  deadlineActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  deadlineEditBtn: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  deadlineEditBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#000000",
  },
  deadlineRemoveBtn: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  deadlineRemoveBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FF6B6B",
  },
  detectedDeadlineCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 2,
    borderRadius: 8,
    padding: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  detectedCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  detectedCardTextCol: {
    flex: 1,
  },
  detectedCardTitle: {
    fontSize: 12,
    fontWeight: "800",
  },
  detectedCardSub: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
  detectedCardBtn: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  detectedCardBtnText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#000000",
  },
  addDeadlineCardEmpty: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 2,
    borderRadius: 8,
    padding: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  addDeadlineEmptyTextCol: {
    flex: 1,
  },
  addDeadlineEmptyTitle: {
    fontSize: 13,
    fontWeight: "800",
  },
  addDeadlineEmptySub: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
});
