import { Collection, SavedItem } from "../types/models";
import { useSimpanInStore } from "../store/useSimpanInStore";
import { showNeoToast } from "../store/useToastStore";
import { calculateReminderTimestamp } from "./deadlineNumberDetector";
import { scheduleDeadlineNotification } from "./notificationManager";

async function rescheduleRestoredDeadlines(snapshots: SavedItem[]): Promise<void> {
  const state = useSimpanInStore.getState();
  if (!state.settings.notificationsEnabled) return;

  const now = Date.now();
  const updates: Array<{ id: string; reminderNotificationId: string | null }> = [];

  for (const snapshot of snapshots) {
    if (!snapshot.deadline || snapshot.deadline <= now) continue;
    const timing = snapshot.reminderTiming || "h1";
    const reminderTimestamp =
      timing === "custom" && snapshot.customReminderTime
        ? snapshot.customReminderTime
        : calculateReminderTimestamp(snapshot.deadline, timing);

    const notifId = await scheduleDeadlineNotification({
      itemId: snapshot.id,
      title: snapshot.title,
      deadlineTimestamp: snapshot.deadline,
      reminderTimestamp,
      timing,
      enabled: true,
      promptPermission: false,
    });
    if (notifId) {
      updates.push({ id: snapshot.id, reminderNotificationId: notifId });
    }
  }

  if (updates.length > 0) {
    useSimpanInStore.getState().setLocalReminderNotificationIds(updates);
  }
}

export function performDeleteLinkWithUndo(item: SavedItem): void {
  performDeleteLinksWithUndo([item]);
}

export function performDeleteLinksWithUndo(items: SavedItem[]): void {
  if (items.length === 0) return;
  const snapshots: SavedItem[] = items.map((it) => ({
    ...it,
    tags: [...it.tags],
  }));
  useSimpanInStore.getState().deleteLinks(snapshots.map((s) => s.id));
  const msg =
    snapshots.length === 1
      ? `Tautan "${snapshots[0].title}" dihapus`
      : `${snapshots.length} tautan dihapus`;
  const restoredMsg =
    snapshots.length === 1
      ? "Tautan dikembalikan"
      : `${snapshots.length} tautan dikembalikan`;

  showNeoToast({
    message: msg,
    tone: "danger",
    actionLabel: "Urungkan",
    durationMs: 4500,
    onAction: () => {
      useSimpanInStore.getState().restoreDeletedLinks(snapshots);
      rescheduleRestoredDeadlines(snapshots).catch(() => {});
      showNeoToast({
        message: restoredMsg,
        tone: "info",
        durationMs: 2200,
      });
    },
  });
}

export function performDeleteCollectionWithUndo(collection: Collection): void {
  if (collection.isSystem) return;
  const state = useSimpanInStore.getState();
  const snapshot: Collection = { ...collection };
  const reparentedChildIds = state.collections
    .filter((c) => c.parentId === collection.id)
    .map((c) => c.id);
  const movedItemIds = state.items
    .filter((it) => it.collectionId === collection.id)
    .map((it) => it.id);

  state.deleteCollection(collection.id);
  showNeoToast({
    message: `Koleksi "${snapshot.name}" dihapus`,
    tone: "danger",
    actionLabel: "Urungkan",
    durationMs: 4500,
    onAction: () => {
      useSimpanInStore.getState().restoreDeletedCollection({
        collection: snapshot,
        reparentedChildIds,
        movedItemIds,
      });
      showNeoToast({
        message: "Koleksi dikembalikan",
        tone: "info",
        durationMs: 2200,
      });
    },
  });
}

export function notifyLinkSavedToast(
  collectionName?: string,
  onOpen?: () => void
): void {
  showNeoToast({
    message: collectionName
      ? `Tersimpan ke ${collectionName}`
      : "Tautan berhasil disimpan",
    tone: "success",
    durationMs: 3200,
    ...(onOpen ? { actionLabel: "Lihat", onAction: onOpen } : {}),
  });
}

export function notifyLinkCopiedToast(): void {
  showNeoToast({
    message: "Link disalin ke papan klip",
    tone: "info",
    durationMs: 2300,
  });
}

export function notifyTogglePinToast(wasPinned: boolean): void {
  showNeoToast({
    message: wasPinned ? "Sematan dilepas" : "Disematkan ke atas",
    tone: "info",
    durationMs: 2000,
  });
}
