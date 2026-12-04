import { SavedItem } from "../types/models";
import { calculateReminderTimestamp } from "./deadlineNumberDetector";

export type ActiveReminderTiming = "h3" | "h1" | "h0" | "custom";

export interface PlannedDeadlineNotification {
  itemId: string;
  title: string;
  deadlineTimestamp: number;
  reminderTimestamp: number;
  timing: ActiveReminderTiming;
}

export function getEffectiveReminderTiming(
  timing?: "h3" | "h1" | "h0" | "custom" | null,
  customReminderTime?: number | null
): ActiveReminderTiming {
  if (timing === "custom" && customReminderTime) {
    return "custom";
  }
  if (timing === "h3" || timing === "h1" || timing === "h0") {
    return timing;
  }
  return "h1";
}

/**
 * Computes which items need a local OS deadline notification scheduled on this device:
 * - Only items with an upcoming `deadline` (> now)
 * - Skips items that already hold a local `reminderNotificationId` unless `force` is true
 */
export function planUpcomingDeadlineReminders(
  items: readonly SavedItem[],
  now: number = Date.now(),
  options?: { force?: boolean }
): PlannedDeadlineNotification[] {
  const force = Boolean(options?.force);
  const planned: PlannedDeadlineNotification[] = [];

  for (const item of items) {
    if (typeof item.deadline !== "number" || item.deadline <= now) {
      continue;
    }
    if (!force && item.reminderNotificationId) {
      continue;
    }

    const timing = getEffectiveReminderTiming(
      item.reminderTiming,
      item.customReminderTime
    );
    const reminderTimestamp = calculateReminderTimestamp(
      item.deadline,
      timing,
      item.customReminderTime
    );

    planned.push({
      itemId: item.id,
      title: item.title,
      deadlineTimestamp: item.deadline,
      reminderTimestamp,
      timing,
    });
  }

  return planned;
}
