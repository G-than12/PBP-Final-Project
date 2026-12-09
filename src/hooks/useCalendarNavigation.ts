import { useCallback, useMemo, useState } from "react";
import * as Haptics from "expo-haptics";
import type { CalendarCell } from "../components/calendar/ArchiveCalendarCard";
import { formatDeadlineFullDate } from "../utils/deadlineNumberDetector";

/**
 * Formats a timestamp or Date as local `YYYY-MM-DD`.
 */
export function formatLocalDateKey(input: number | Date): string {
  const d = typeof input === "number" ? new Date(input) : input;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Steps `(year, month)` backward or forward by one calendar month, handling year rollovers.
 */
export function stepCalendarMonth(
  year: number,
  month: number,
  delta: -1 | 1
): { year: number; month: number } {
  if (delta < 0) {
    return month === 0
      ? { year: year - 1, month: 11 }
      : { year, month: month - 1 };
  }
  return month === 11
    ? { year: year + 1, month: 0 }
    : { year, month: month + 1 };
}

/**
 * Generates a Monday-first 35- or 42-slot calendar grid for the given month/year.
 */
export function buildCalendarGrid(year: number, month: number): CalendarCell[] {
  const firstDayIndex = new Date(year, month, 1).getDay();
  const startOffset = (firstDayIndex + 6) % 7;
  const daysInCurrentMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];

  const prev = stepCalendarMonth(year, month, -1);
  for (let i = startOffset - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    cells.push({
      day,
      month: prev.month,
      year: prev.year,
      isCurrentMonth: false,
      dateKey: `${prev.year}-${String(prev.month + 1).padStart(2, "0")}-${String(
        day
      ).padStart(2, "0")}`,
    });
  }

  for (let day = 1; day <= daysInCurrentMonth; day++) {
    cells.push({
      day,
      month,
      year,
      isCurrentMonth: true,
      dateKey: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(
        2,
        "0"
      )}`,
    });
  }

  const next = stepCalendarMonth(year, month, 1);
  const totalSlots = cells.length > 35 ? 42 : 35;
  const remaining = totalSlots - cells.length;
  for (let day = 1; day <= remaining; day++) {
    cells.push({
      day,
      month: next.month,
      year: next.year,
      isCurrentMonth: false,
      dateKey: `${next.year}-${String(next.month + 1).padStart(2, "0")}-${String(
        day
      ).padStart(2, "0")}`,
    });
  }

  return cells;
}

/**
 * Manages calendar month/year navigation, today detection, selected date state,
 * and Monday-first grid generation.
 */
export function useCalendarNavigation() {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => formatLocalDateKey(today), [today]);

  const [viewPeriod, setViewPeriod] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const prevMonth = useCallback(() => {
    Haptics.selectionAsync();
    setViewPeriod((curr) => stepCalendarMonth(curr.year, curr.month, -1));
  }, []);

  const nextMonth = useCallback(() => {
    Haptics.selectionAsync();
    setViewPeriod((curr) => stepCalendarMonth(curr.year, curr.month, 1));
  }, []);

  const jumpToToday = useCallback(() => {
    Haptics.selectionAsync();
    setViewPeriod({
      year: today.getFullYear(),
      month: today.getMonth(),
    });
    setSelectedDateKey(todayKey);
  }, [today, todayKey]);

  const calendarGrid = useMemo(
    () => buildCalendarGrid(viewPeriod.year, viewPeriod.month),
    [viewPeriod.year, viewPeriod.month]
  );

  const selectedDateFormatted = useMemo(() => {
    const parts = selectedDateKey.split("-").map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return formatDeadlineFullDate(d.getTime());
    }
    return selectedDateKey;
  }, [selectedDateKey]);

  const isViewingToday =
    selectedDateKey === todayKey &&
    viewPeriod.month === today.getMonth() &&
    viewPeriod.year === today.getFullYear();

  const selectedDateHeading =
    selectedDateKey === todayKey ? "Hari Ini" : selectedDateFormatted;

  return {
    today,
    todayKey,
    currentYear: viewPeriod.year,
    currentMonth: viewPeriod.month,
    selectedDateKey,
    setSelectedDateKey,
    calendarGrid,
    selectedDateFormatted,
    selectedDateHeading,
    isViewingToday,
    prevMonth,
    nextMonth,
    jumpToToday,
  };
}
