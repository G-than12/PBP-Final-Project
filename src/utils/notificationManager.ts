import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { formatDeadlineDate } from "./deadlineNumberDetector";

const UNREVIEWED_NOTIF_ID_KEY = "simpanin_unreviewed_notif_id_v1";

// Configure how notifications behave when app is in foreground (native only)
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

let unreviewedNotificationId: string | null = null;
let notificationsEnabledFlag = false;

export function syncNotificationEnabledState(enabled: boolean): void {
  notificationsEnabledFlag = Boolean(enabled);
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("simpanin_reminders", {
    name: "Pengingat SimpanIn",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#F7CB54",
  });
}

/**
 * Checks whether OS notification permission is already granted without prompting UI.
 */
export async function hasNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") {
    return typeof Notification !== "undefined" && Notification.permission === "granted";
  }

  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") return false;
    await ensureAndroidChannel();
    return true;
  } catch {
    return false;
  }
}

/**
 * Request real notification permissions from the OS
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") {
    if (typeof Notification !== "undefined") {
      const perm = await Notification.requestPermission();
      return perm === "granted";
    }
    return false;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      return false;
    }

    await ensureAndroidChannel();
    return true;
  } catch (err) {
    console.warn("Error requesting notification permission:", err);
    return false;
  }
}

/**
 * Send an immediate test notification to verify notifications work on device
 */
export async function sendImmediateTestNotification(unreviewedCount = 0): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  if (Platform.OS === "web") {
    try {
      const bodyText =
        unreviewedCount > 0
          ? `Ada ${unreviewedCount} simpanan yang belum kamu lihat. Yuk, geser di Mode Fokus!`
          : "Pengingat SimpanIn aktif! Kami akan mengingatkanmu saat simpananmu menumpuk.";
      new Notification("SimpanIn · Jangan Lupakan Simpananmu", { body: bodyText });
      return true;
    } catch {
      return false;
    }
  }

  try {
    const bodyText =
      unreviewedCount > 0
        ? `Ada ${unreviewedCount} simpanan yang belum kamu lihat. Yuk, geser di Mode Fokus!`
        : "Pengingat SimpanIn aktif! Kami akan mengingatkanmu saat simpananmu menumpuk.";

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "SimpanIn · Jangan Lupakan Simpananmu",
        body: bodyText,
        data: { url: "/focus" },
        sound: true,
      },
      trigger: null,
    });

    return true;
  } catch (err) {
    console.warn("Failed to send test notification:", err);
    return false;
  }
}

export async function cancelUnreviewedReminder(): Promise<void> {
  if (Platform.OS === "web") {
    unreviewedNotificationId = null;
    return;
  }

  try {
    const storedId = await AsyncStorage.getItem(UNREVIEWED_NOTIF_ID_KEY);
    const idsToCancel = new Set<string>();
    if (unreviewedNotificationId) idsToCancel.add(unreviewedNotificationId);
    if (storedId) idsToCancel.add(storedId);

    for (const id of idsToCancel) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    }
    unreviewedNotificationId = null;
    await AsyncStorage.removeItem(UNREVIEWED_NOTIF_ID_KEY);
  } catch (err) {
    console.warn("Failed to cancel unreviewed reminder:", err);
  }
}

/**
 * Schedule recurring unreviewed links reminder (native only, respects `notificationsEnabled`).
 * Persists notification ID in AsyncStorage so it stays cancellable across app restarts.
 */
export async function scheduleUnreviewedReminder(
  unreviewedCount: number,
  options?: { enabled?: boolean; promptPermission?: boolean }
): Promise<string | null> {
  const isEnabled = options?.enabled ?? notificationsEnabledFlag;
  if (Platform.OS === "web" || !isEnabled) {
    return null;
  }

  if (unreviewedCount <= 0) {
    await cancelUnreviewedReminder();
    return null;
  }

  const granted = options?.promptPermission
    ? await requestNotificationPermission()
    : await hasNotificationPermission();
  if (!granted) return null;

  try {
    await cancelUnreviewedReminder();

    const nextId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "SimpanIn · Pengingat Santai",
        body: `Ada ${unreviewedCount} link favorit yang belum sempat kamu buka. Tinjau sebentar di Mode Fokus yuk!`,
        data: { url: "/focus" },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 60 * 60 * 6,
        repeats: true,
        channelId: "simpanin_reminders",
      },
    });

    unreviewedNotificationId = nextId;
    await AsyncStorage.setItem(UNREVIEWED_NOTIF_ID_KEY, nextId);
    return nextId;
  } catch (err) {
    console.warn("Failed to schedule reminder:", err);
    return null;
  }
}

/**
 * Schedule a native local notification for an item's deadline (native only, respects `notificationsEnabled`).
 */
export async function scheduleDeadlineNotification({
  itemId,
  title,
  deadlineTimestamp,
  reminderTimestamp,
  timing,
  enabled,
  promptPermission = true,
}: {
  itemId: string;
  title: string;
  deadlineTimestamp: number;
  reminderTimestamp: number;
  timing: "h3" | "h1" | "h0" | "custom";
  enabled?: boolean;
  promptPermission?: boolean;
}): Promise<string | null> {
  if (Platform.OS === "web") {
    return null;
  }

  const isEnabled = enabled ?? notificationsEnabledFlag;
  if (!isEnabled) {
    return null;
  }

  const granted = promptPermission
    ? await requestNotificationPermission()
    : await hasNotificationPermission();
  if (!granted) return null;

  try {
    const formattedDeadline = formatDeadlineDate(deadlineTimestamp);
    let timingNote = "";
    if (timing === "h3") timingNote = "3 hari lagi";
    else if (timing === "h1") timingNote = "besok";
    else if (timing === "h0") timingNote = "hari ini";
    else timingNote = "segera";

    const bodyText = `Tenggat simpanan "${title}" ${timingNote} (${formattedDeadline}). Buka simpanan untuk cek info lengkap.`;

    const now = Date.now();
    let triggerDate = new Date(reminderTimestamp);
    if (reminderTimestamp <= now) {
      if (deadlineTimestamp <= now && !promptPermission) {
        return null;
      }
      // If reminder window already passed for an upcoming deadline, fire shortly as catch-up
      triggerDate = new Date(now + 5000);
    }

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "⏰ Pengingat Tenggat SimpanIn",
        body: bodyText,
        data: { url: `/link/${itemId}`, itemId },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: "simpanin_reminders",
      },
    });

    return notificationId;
  } catch (err) {
    console.warn("Failed to schedule deadline notification:", err);
    return null;
  }
}

/**
 * Cancel an item's scheduled deadline notification
 */
export async function cancelDeadlineNotification(notificationId?: string | null) {
  if (Platform.OS === "web" || !notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (err) {
    console.warn("Failed to cancel scheduled deadline notification:", err);
  }
}

/**
 * Cancel all scheduled notifications when turned off
 */
export async function cancelAllReminders() {
  unreviewedNotificationId = null;
  if (Platform.OS === "web") return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await AsyncStorage.removeItem(UNREVIEWED_NOTIF_ID_KEY);
  } catch (err) {
    console.warn("Failed to cancel reminders:", err);
  }
}
