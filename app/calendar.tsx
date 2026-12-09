import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Calendar as CalendarIcon,
  LayoutGrid,
} from "lucide-react-native";
import { useSimpanInStore } from "../src/store/useSimpanInStore";
import {
  THEME_LIGHT,
  THEME_DARK,
  NEO_SHADOW_SM,
} from "../src/constants/theme";
import { safeBack } from "../src/utils/navigation";
import { SavedItem } from "../src/types/models";
import { ArchiveCalendarCard } from "../src/components/calendar/ArchiveCalendarCard";
import { ArchiveSelectedDateList } from "../src/components/calendar/ArchiveSelectedDateList";
import { ArchiveMediaGrid } from "../src/components/calendar/ArchiveMediaGrid";
import { NeoHeader } from "../src/components/ui/NeoHeader";
import {
  formatLocalDateKey,
  useCalendarNavigation,
} from "../src/hooks/useCalendarNavigation";

type ArchiveMainView = "calendar" | "grid";

export default function CalendarScreen() {
  const router = useRouter();
  const calendarListRef = useRef<React.ComponentRef<typeof FlatList<SavedItem>>>(null);
  const gridListRef = useRef<React.ComponentRef<typeof FlatList<SavedItem>>>(null);
  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const items = useSimpanInStore((state) => state.items);
  const collections = useSimpanInStore((state) => state.collections);

  // Main View: Instagram-style toggle between "calendar" and "grid"
  const [mainView, setMainView] = useState<ArchiveMainView>("calendar");
  const viewSwitchAnim = useRef(new Animated.Value(0)).current;
  const dateListAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    viewSwitchAnim.setValue(0);
    Animated.spring(viewSwitchAnim, {
      toValue: 1,
      tension: 80,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, [mainView]);

  const {
    todayKey,
    currentYear,
    currentMonth,
    selectedDateKey,
    setSelectedDateKey,
    calendarGrid,
    selectedDateFormatted,
    selectedDateHeading,
    isViewingToday,
    prevMonth,
    nextMonth,
    jumpToToday,
  } = useCalendarNavigation();

  useEffect(() => {
    dateListAnim.setValue(0);
    Animated.spring(dateListAnim, {
      toValue: 1,
      tension: 80,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, [selectedDateKey]);

  // Map of dateKey -> items SAVED on that date (createdAt)
  const savedItemsByDate = useMemo(() => {
    const map = new Map<string, SavedItem[]>();
    for (const item of items) {
      if (item.createdAt) {
        const key = formatLocalDateKey(item.createdAt);
        const list = map.get(key) || [];
        list.push(item);
        map.set(key, list);
      }
    }
    return map;
  }, [items]);

  // Map of dateKey -> items with DEADLINE on that date
  const deadlineItemsByDate = useMemo(() => {
    const map = new Map<string, SavedItem[]>();
    for (const item of items) {
      if (item.deadline) {
        const key = formatLocalDateKey(item.deadline);
        const list = map.get(key) || [];
        list.push(item);
        map.set(key, list);
      }
    }
    return map;
  }, [items]);

  // All items sorted newest to oldest for the Instagram-style Grid view
  const allSavedItemsChronological = useMemo(() => {
    return [...items].sort((a, b) => b.createdAt - a.createdAt);
  }, [items]);

  // Metrics for the currently viewed month
  const monthActivityCount = useMemo(() => {
    let deadlines = 0;
    let saved = 0;
    for (const item of items) {
      const createdDate = new Date(item.createdAt);
      if (
        createdDate.getFullYear() === currentYear &&
        createdDate.getMonth() === currentMonth
      ) {
        saved++;
      }
      if (item.deadline) {
        const dlDate = new Date(item.deadline);
        if (
          dlDate.getFullYear() === currentYear &&
          dlDate.getMonth() === currentMonth
        ) {
          deadlines++;
        }
      }
    }
    return { deadlines, saved };
  }, [items, currentYear, currentMonth]);

  // Selected date items
  const selectedDateDeadlineItems = useMemo(() => {
    return deadlineItemsByDate.get(selectedDateKey) || [];
  }, [deadlineItemsByDate, selectedDateKey]);

  const selectedDateSavedItems = useMemo(() => {
    return savedItemsByDate.get(selectedDateKey) || [];
  }, [savedItemsByDate, selectedDateKey]);

  // Combined unique items for selected date
  const selectedDateItems = useMemo(() => {
    const seen = new Set<string>();
    const list: SavedItem[] = [];

    for (const it of selectedDateSavedItems) {
      if (!seen.has(it.id)) {
        seen.add(it.id);
        list.push(it);
      }
    }
    for (const it of selectedDateDeadlineItems) {
      if (!seen.has(it.id)) {
        seen.add(it.id);
        list.push(it);
      }
    }
    return list;
  }, [selectedDateDeadlineItems, selectedDateSavedItems]);

  const selectedDateSubheading =
    selectedDateKey === todayKey
      ? `${selectedDateFormatted} · ${selectedDateSavedItems.length} postingan disimpan`
      : `${selectedDateSavedItems.length} postingan disimpan · ${selectedDateDeadlineItems.length} tenggat`;

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      <NeoHeader
        title="Arsip Simpanan"
        subtitle="Linimasa postingan & tanggal simpan"
        alignTitle="left"
        onBack={() => safeBack(router, "/home")}
        rightSlot={
          !isViewingToday ? (
            <TouchableOpacity
              style={[styles.todayQuickBtn, { borderColor: isDark ? "#4A4640" : "#000000" }]}
              onPress={jumpToToday}
              accessibilityLabel="Kembali ke Hari Ini"
            >
              <Text style={styles.todayQuickBtnText}>Hari Ini</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.headerRightPlaceholder} />
          )
        }
      />

      {/* Clean Instagram Archive Switcher Tabs: Kalender vs Grid (Fixed, Zero Layout Shift) */}
      <View style={styles.switcherContainer}>
        <View style={styles.igViewSwitcher}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.igSwitchTab,
              mainView === "calendar" && styles.igSwitchTabActive,
              {
                backgroundColor: mainView === "calendar" ? "#F7CB54" : theme.card,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={() => {
              if (mainView !== "calendar") {
                Haptics.selectionAsync();
                setMainView("calendar");
                calendarListRef.current?.scrollToOffset({ offset: 0, animated: false });
              }
            }}
          >
            <CalendarIcon
              size={15}
              color={mainView === "calendar" ? "#000000" : theme.text}
            />
            <Text
              style={[
                styles.igSwitchTabText,
                { color: mainView === "calendar" ? "#000000" : theme.text },
              ]}
            >
              Kalender Arsip
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.igSwitchTab,
              mainView === "grid" && styles.igSwitchTabActive,
              {
                backgroundColor: mainView === "grid" ? "#F7CB54" : theme.card,
                borderColor: isDark ? "#4A4640" : "#000000",
              },
            ]}
            onPress={() => {
              if (mainView !== "grid") {
                Haptics.selectionAsync();
                setMainView("grid");
                gridListRef.current?.scrollToOffset({ offset: 0, animated: false });
              }
            }}
          >
            <LayoutGrid
              size={15}
              color={mainView === "grid" ? "#000000" : theme.text}
            />
            <Text
              style={[
                styles.igSwitchTabText,
                { color: mainView === "grid" ? "#000000" : theme.text },
              ]}
            >
              Grid Semua Arsip ({items.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {mainView === "calendar" ? (
        <ArchiveSelectedDateList
          listRef={calendarListRef}
          heading={selectedDateHeading}
          subheading={selectedDateSubheading}
          selectedDateItems={selectedDateItems}
          selectedDateSavedItems={selectedDateSavedItems}
          selectedDateDeadlineItems={selectedDateDeadlineItems}
          collections={collections}
          dateListAnim={dateListAnim}
          isDark={isDark}
          onOpenItem={(id) => router.push(`/link/${id}`)}
          topHeaderComponent={
            <ArchiveCalendarCard
              currentMonth={currentMonth}
              currentYear={currentYear}
              monthActivityCount={monthActivityCount}
              calendarGrid={calendarGrid}
              selectedDateKey={selectedDateKey}
              todayKey={todayKey}
              savedItemsByDate={savedItemsByDate}
              deadlineItemsByDate={deadlineItemsByDate}
              isDark={isDark}
              onPrevMonth={prevMonth}
              onNextMonth={nextMonth}
              onSelectDate={(dateKey, hasActivity, isAlreadySelected) => {
                if (isAlreadySelected && hasActivity) {
                  router.push(`/focus?dateKey=${dateKey}`);
                } else {
                  setSelectedDateKey(dateKey);
                }
              }}
            />
          }
        />
      ) : (
        <ArchiveMediaGrid
          listRef={gridListRef}
          items={allSavedItemsChronological}
          viewSwitchAnim={viewSwitchAnim}
          isDark={isDark}
          onOpenItem={(id) => router.push(`/link/${id}`)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  todayQuickBtn: {
    height: 42,
    backgroundColor: "#F7CB54",
    borderWidth: 2,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
    ...NEO_SHADOW_SM,
  },
  todayQuickBtnText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
  headerRightPlaceholder: {
    width: 42,
    height: 42,
  },
  switcherContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  // Instagram Archive Tabs: Single Clean Row with Good Breathing Room
  igViewSwitcher: {
    flexDirection: "row",
    gap: 10,
  },
  igSwitchTab: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 2,
    borderColor: "#000000",
    borderRadius: 9,
    paddingVertical: 10,
    ...NEO_SHADOW_SM,
  },
  igSwitchTabActive: {
    borderWidth: 2,
  },
  igSwitchTabText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#000000",
  },
});
