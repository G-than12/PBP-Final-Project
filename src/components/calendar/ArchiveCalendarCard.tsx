import React from "react";
import { View, Text, TouchableOpacity, Image, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { ChevronLeft, ChevronRight, Bookmark } from "lucide-react-native";
import { SavedItem } from "../../types/models";
import { THEME_LIGHT, THEME_DARK, NEO_SHADOW_SM } from "../../constants/theme";
import { NeoCard } from "../ui/NeoCard";
import { PlatformLogo } from "../ui/PlatformLogo";
import { resolveItemPlatform } from "../../utils/metadataParser";

export interface CalendarCell {
  day: number;
  month: number;
  year: number;
  isCurrentMonth: boolean;
  dateKey: string;
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

interface ArchiveCalendarCardProps {
  currentMonth: number;
  currentYear: number;
  monthActivityCount: { saved: number; deadlines: number };
  calendarGrid: CalendarCell[];
  selectedDateKey: string;
  todayKey: string;
  savedItemsByDate: Map<string, SavedItem[]>;
  deadlineItemsByDate: Map<string, SavedItem[]>;
  isDark: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDate: (
    dateKey: string,
    hasActivity: boolean,
    isAlreadySelected: boolean,
  ) => void;
}

export function ArchiveCalendarCard({
  currentMonth,
  currentYear,
  monthActivityCount,
  calendarGrid,
  selectedDateKey,
  todayKey,
  savedItemsByDate,
  deadlineItemsByDate,
  isDark,
  onPrevMonth,
  onNextMonth,
  onSelectDate,
}: ArchiveCalendarCardProps) {
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  return (
    <NeoCard color={theme.card} style={styles.calendarContainerCard}>
      <View style={styles.monthNavRow}>
        <TouchableOpacity
          style={[
            styles.monthArrowBtn,
            {
              backgroundColor: isDark ? "#2E2B28" : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onPrevMonth}
          accessibilityLabel="Bulan Sebelumnya"
        >
          <ChevronLeft size={20} color={theme.text} />
        </TouchableOpacity>

        <View style={styles.monthTitleWrapper}>
          <Text style={[styles.monthTitleText, { color: theme.text }]}>
            {MONTH_NAMES[currentMonth]} {currentYear}
          </Text>
          <Text style={[styles.monthSubtitleText, { color: theme.textMuted }]}>
            {monthActivityCount.saved} postingan disimpan ·{" "}
            {monthActivityCount.deadlines} tenggat
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.monthArrowBtn,
            {
              backgroundColor: isDark ? "#2E2B28" : "#FFFFFF",
              borderColor: isDark ? "#4A4640" : "#000000",
            },
          ]}
          onPress={onNextMonth}
          accessibilityLabel="Bulan Berikutnya"
        >
          <ChevronRight size={20} color={theme.text} />
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.dayLabelsRow,
          { borderBottomColor: isDark ? "#3A3630" : "#EAE6DE" },
        ]}
      >
        {DAY_LABELS.map((label, idx) => (
          <View key={label} style={styles.dayLabelCell}>
            <Text
              style={[
                styles.dayLabelText,
                idx >= 5 && styles.dayLabelWeekend,
                { color: theme.textMuted },
              ]}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.gridContainer}>
        {calendarGrid.map((cell) => {
          const isSelected = cell.dateKey === selectedDateKey;
          const isToday = cell.dateKey === todayKey;

          const cellSaved = savedItemsByDate.get(cell.dateKey) || [];
          const cellDeadlines = deadlineItemsByDate.get(cell.dateKey) || [];

          const hasSaved = cellSaved.length > 0;
          const hasDeadlines = cellDeadlines.length > 0;

          const firstSavedItem = cellSaved[0];
          const hasThumbImage = Boolean(firstSavedItem?.image);

          return (
            <TouchableOpacity
              key={cell.dateKey}
              activeOpacity={0.8}
              onPress={() => {
                Haptics.selectionAsync();
                onSelectDate(
                  cell.dateKey,
                  hasSaved || hasDeadlines,
                  isSelected,
                );
              }}
              style={[
                styles.archiveGridCell,
                isToday &&
                  !isSelected && [
                    styles.archiveGridCellToday,
                    {
                      backgroundColor: isDark ? "#383120" : "#FFF9E6",
                      borderColor: isDark ? "#7A6830" : "#000000",
                    },
                  ],
                isSelected && styles.archiveGridCellSelected,
                hasSaved &&
                  !isSelected && [
                    styles.archiveGridCellHasSaved,
                    { borderColor: isDark ? "#4A4640" : "#000000" },
                  ],
              ]}
            >
              {hasSaved && firstSavedItem && (
                <View style={styles.cellVisualContainer}>
                  {hasThumbImage ? (
                    <Image
                      source={{ uri: firstSavedItem.image }}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                    />
                  ) : (
                    <View
                      style={[
                        styles.cellPlatformFallback,
                        { backgroundColor: isDark ? "#2A2724" : "#F0EAE1" },
                      ]}
                    >
                      <PlatformLogo
                        platform={resolveItemPlatform(
                          firstSavedItem.source,
                          firstSavedItem.url,
                        )}
                        size={14}
                      />
                    </View>
                  )}
                  <View style={styles.cellDarkOverlay} />
                </View>
              )}

              <Text
                style={[
                  styles.cellDayText,
                  !cell.isCurrentMonth && styles.cellDayTextMuted,
                  hasSaved && styles.cellDayTextWhite,
                  isSelected && styles.cellDayTextSelected,
                  {
                    color: isSelected
                      ? "#000000"
                      : hasSaved
                        ? "#FFFFFF"
                        : cell.isCurrentMonth
                          ? theme.text
                          : "#B0AAA0",
                  },
                ]}
              >
                {cell.day}
              </Text>

              {hasSaved && (
                <View style={styles.cellMultipleBadge}>
                  <Text style={styles.cellMultipleBadgeText}>
                    {cellSaved.length}
                  </Text>
                </View>
              )}

              {hasDeadlines && (
                <View
                  style={[
                    styles.cellDeadlineDot,
                    cellDeadlines.some(
                      (d) => d.deadline && d.deadline < Date.now(),
                    )
                      ? styles.cellDeadlineDotPassed
                      : styles.cellDeadlineDotActive,
                  ]}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View
        style={[
          styles.legendRow,
          { borderTopColor: isDark ? "#3A3630" : "#EAE6DE" },
        ]}
      >
        <View style={styles.legendItem}>
          <View style={styles.legendMiniThumb}>
            <Bookmark size={9} color="#000000" />
          </View>
          <Text style={[styles.legendText, { color: theme.textMuted }]}>
            Thumbnail = Postingan Disimpan
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: "#EF4444" }]} />
          <Text style={[styles.legendText, { color: theme.textMuted }]}>
            Tenggat Waktu
          </Text>
        </View>
      </View>
    </NeoCard>
  );
}

const styles = StyleSheet.create({
  calendarContainerCard: {
    marginBottom: 20,
    padding: 16,
    borderRadius: 14,
  },
  monthNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  monthArrowBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#000000",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    ...NEO_SHADOW_SM,
  },
  monthTitleWrapper: {
    alignItems: "center",
  },
  monthTitleText: {
    fontSize: 18,
    fontWeight: "900",
  },
  monthSubtitleText: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 3,
  },
  dayLabelsRow: {
    flexDirection: "row",
    marginBottom: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: "#EAE6DE",
    paddingBottom: 8,
  },
  dayLabelCell: {
    flex: 1,
    alignItems: "center",
  },
  dayLabelText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  dayLabelWeekend: {
    color: "#EF4444",
  },
  gridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  archiveGridCell: {
    width: "13.6%",
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    borderRadius: 8,
    marginVertical: 4,
    overflow: "hidden",
  },
  archiveGridCellSelected: {
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    borderColor: "#000000",
    ...NEO_SHADOW_SM,
  },
  archiveGridCellToday: {
    borderWidth: 1.5,
    borderColor: "#000000",
    backgroundColor: "#FFF9E6",
  },
  archiveGridCellHasSaved: {
    borderWidth: 1.5,
    borderColor: "#000000",
  },
  cellVisualContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 6,
    overflow: "hidden",
  },
  cellPlatformFallback: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#F0EAE1",
    justifyContent: "center",
    alignItems: "center",
  },
  cellDarkOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  cellDayText: {
    fontSize: 13,
    fontWeight: "800",
  },
  cellDayTextMuted: {
    opacity: 0.35,
  },
  cellDayTextWhite: {
    color: "#FFFFFF",
    fontWeight: "900",
    textShadowColor: "#000000",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  cellDayTextSelected: {
    color: "#000000",
    fontSize: 14,
    fontWeight: "900",
  },
  cellMultipleBadge: {
    position: "absolute",
    top: 2,
    right: 2,
    backgroundColor: "#F7CB54",
    borderWidth: 1,
    borderColor: "#000000",
    borderRadius: 4,
    minWidth: 14,
    height: 14,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 2.5,
  },
  cellMultipleBadgeText: {
    fontSize: 8.5,
    fontWeight: "900",
    color: "#000000",
    textAlign: "center",
  },
  cellDeadlineDot: {
    position: "absolute",
    bottom: 3,
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "#000000",
  },
  cellDeadlineDotActive: {
    backgroundColor: "#EF4444",
  },
  cellDeadlineDotPassed: {
    backgroundColor: "#EF4444",
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#EAE6DE",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendMiniThumb: {
    width: 14,
    height: 14,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "#000000",
    backgroundColor: "#F7CB54",
    justifyContent: "center",
    alignItems: "center",
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#000000",
  },
  legendText: {
    fontSize: 11,
    fontWeight: "600",
  },
});
