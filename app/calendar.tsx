import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ChevronLeft,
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
import { formatDeadlineFullDate } from "../src/utils/deadlineNumberDetector";
import { SavedItem } from "../src/types/models";
import {
  ArchiveCalendarCard,
  CalendarCell,
} from "../src/components/calendar/ArchiveCalendarCard";
import { ArchiveSelectedDateList } from "../src/components/calendar/ArchiveSelectedDateList";
import { ArchiveMediaGrid } from "../src/components/calendar/ArchiveMediaGrid";

type ArchiveMainView = "calendar" | "grid";

export default function CalendarScreen() {
  const router = useRouter();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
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

  // Current calendar view month/year
  const today = useMemo(() => new Date(), []);
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());

  // Selected date key (YYYY-MM-DD)
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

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
        const d = new Date(item.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
        const d = new Date(item.deadline);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

  // All items with deadlines
  const allDeadlineItems = useMemo(() => {
    return items
      .filter((i) => Boolean(i.deadline))
      .sort((a, b) => (a.deadline || 0) - (b.deadline || 0));
  }, [items]);

  // Metrics for the currently viewed month
  const monthActivityCount = useMemo(() => {
    let deadlines = 0;
    let saved = 0;
    for (const item of allDeadlineItems) {
      if (item.deadline) {
        const d = new Date(item.deadline);
        if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
          deadlines++;
        }
      }
    }
    for (const item of items) {
      const d = new Date(item.createdAt);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        saved++;
      }
    }
    return { deadlines, saved };
  }, [allDeadlineItems, items, currentYear, currentMonth]);

  // Month navigation
  const prevMonth = () => {
    Haptics.selectionAsync();
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    Haptics.selectionAsync();
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    Haptics.selectionAsync();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
    setSelectedDateKey(todayKey);
  };

  // Generate calendar grid (Monday-first)
  const calendarGrid = useMemo(() => {
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const startOffset = (firstDayIndex + 6) % 7;
    const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const cells: CalendarCell[] = [];

    // Leading days from previous month
    const prevMonthIdx = currentMonth === 0 ? 11 : currentMonth - 1;
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    for (let i = startOffset - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const dateKey = `${prevYear}-${String(prevMonthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({
        day,
        month: prevMonthIdx,
        year: prevYear,
        isCurrentMonth: false,
        dateKey,
      });
    }

    // Days in current month
    for (let day = 1; day <= daysInCurrentMonth; day++) {
      const dateKey = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({
        day,
        month: currentMonth,
        year: currentYear,
        isCurrentMonth: true,
        dateKey,
      });
    }

    // Trailing days from next month
    const nextMonthIdx = currentMonth === 11 ? 0 : currentMonth + 1;
    const nextYear = currentMonth === 11 ? currentYear + 1 : currentYear;
    const totalSlots = cells.length > 35 ? 42 : 35;
    const remaining = totalSlots - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const dateKey = `${nextYear}-${String(nextMonthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({
        day,
        month: nextMonthIdx,
        year: nextYear,
        isCurrentMonth: false,
        dateKey,
      });
    }

    return cells;
  }, [currentYear, currentMonth]);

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

  const selectedDateFormatted = useMemo(() => {
    const parts = selectedDateKey.split("-").map(Number);
    if (parts.length === 3) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return formatDeadlineFullDate(d.getTime());
    }
    return selectedDateKey;
  }, [selectedDateKey]);

  const isViewingToday =
    selectedDateKey === todayKey &&
    currentMonth === today.getMonth() &&
    currentYear === today.getFullYear();

  const selectedDateHeading =
    selectedDateKey === todayKey ? "Hari Ini" : selectedDateFormatted;

  const selectedDateSubheading =
    selectedDateKey === todayKey
      ? `${selectedDateFormatted} · ${selectedDateSavedItems.length} postingan disimpan`
      : `${selectedDateSavedItems.length} postingan disimpan · ${selectedDateDeadlineItems.length} tenggat`;

  return (
    <SafeAreaView edges={["top"]} style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Header - Exact 68px height & 2px border */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[
            styles.iconBtn,
            { backgroundColor: theme.surface, borderColor: isDark ? "#4A4640" : "#000000" },
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            safeBack(router, "/home");
          }}
          accessibilityLabel="Kembali"
        >
          <ChevronLeft size={22} color={theme.text} />
        </TouchableOpacity>

        <View style={styles.headerTitleCol}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            Arsip Simpanan
          </Text>
          <Text style={[styles.headerSubtitle, { color: theme.textMuted }]}>
            Linimasa postingan & tanggal simpan
          </Text>
        </View>

        {!isViewingToday ? (
          <TouchableOpacity
            style={[styles.todayQuickBtn, { borderColor: isDark ? "#4A4640" : "#000000" }]}
            onPress={jumpToToday}
            accessibilityLabel="Kembali ke Hari Ini"
          >
            <Text style={styles.todayQuickBtnText}>Hari Ini</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.headerRightPlaceholder} />
        )}
      </View>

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
                scrollViewRef.current?.scrollTo({ y: 0, animated: false });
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
                scrollViewRef.current?.scrollTo({ y: 0, animated: false });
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

      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {mainView === "calendar" && (
          <>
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

            <ArchiveSelectedDateList
              heading={selectedDateHeading}
              subheading={selectedDateSubheading}
              selectedDateItems={selectedDateItems}
              selectedDateSavedItems={selectedDateSavedItems}
              selectedDateDeadlineItems={selectedDateDeadlineItems}
              collections={collections}
              dateListAnim={dateListAnim}
              isDark={isDark}
              onOpenItem={(id) => router.push(`/link/${id}`)}
            />
          </>
        )}

        {mainView === "grid" && (
          <ArchiveMediaGrid
            items={allSavedItemsChronological}
            viewSwitchAnim={viewSwitchAnim}
            isDark={isDark}
            onOpenItem={(id) => router.push(`/link/${id}`)}
          />
        )}
      </ScrollView>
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
    ...NEO_SHADOW_SM,
  },
  headerTitleCol: {
    flex: 1,
    marginHorizontal: 12,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 1,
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 48,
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
