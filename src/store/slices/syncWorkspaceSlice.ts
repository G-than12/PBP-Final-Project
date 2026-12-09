import type { AppSettings, Collection, SavedItem } from "../../types/models";
import {
  BackupImportMode,
  buildReplaceBackupDatabase,
  mergeBackupDatabase,
} from "../../utils/backupMerge";
import { sanitizeCollectionHierarchy } from "../../utils/collectionHierarchy";
import {
  cancelDeadlineNotification,
  cancelUnreviewedReminder,
  syncNotificationEnabledState,
} from "../../utils/notificationManager";
import {
  enqueueSyncMutations,
  markMutationFailed,
  markMutationSucceeded,
  recordTombstones,
} from "../../utils/syncMerge";
import { clearAllCachedThumbnails } from "../../utils/thumbnailCache";
import { buildDemoSeedData } from "../demoSeedData";
import {
  ApplyCloudSyncResultPayload,
  ImportDatabaseInput,
  ImportDatabaseResult,
  SimpanInSliceCreator,
  SimpanInStoreState,
  SyncWorkspaceSlice,
  SYSTEM_COLLECTION,
  buildEmptyWorkspaceSlice,
  cancelLocalItemNotifications,
} from "./types";

function computeImportTransition(
  state: SimpanInStoreState,
  data: ImportDatabaseInput,
  now: number
) {
  const mode: BackupImportMode = data.mode ?? "merge";
  const backupCols = Array.isArray(data.collections) ? data.collections : [];
  const backupItems = Array.isArray(data.items) ? data.items : [];

  const merged =
    mode === "replace"
      ? buildReplaceBackupDatabase({
          localCollections: state.collections,
          localItems: state.items,
          localDeletedCollections: state.deletedCollections,
          localDeletedItems: state.deletedItems,
          backupCollections: backupCols,
          backupItems,
          systemCollection: SYSTEM_COLLECTION,
          now,
        })
      : mergeBackupDatabase({
          localCollections: state.collections,
          localItems: state.items,
          localDeletedCollections: state.deletedCollections,
          localDeletedItems: state.deletedItems,
          backupCollections: backupCols,
          backupItems,
          systemCollection: SYSTEM_COLLECTION,
          now,
        });

  const nextItemById = new Map(merged.items.map((it) => [it.id, it]));
  const cancelNotificationIds: string[] = [];
  for (const localItem of state.items) {
    if (!localItem.reminderNotificationId) continue;
    const nextItem = nextItemById.get(localItem.id);
    if (
      !nextItem ||
      nextItem.reminderNotificationId !== localItem.reminderNotificationId
    ) {
      cancelNotificationIds.push(localItem.reminderNotificationId);
    }
  }

  const nextSettings: AppSettings =
    mode === "replace" && data.settings
      ? {
          ...state.settings,
          ...(typeof data.settings.darkMode === "boolean"
            ? { darkMode: data.settings.darkMode }
            : {}),
          ...(Array.isArray(data.settings.homeTitle) &&
          data.settings.homeTitle.length === 2
            ? { homeTitle: data.settings.homeTitle }
            : {}),
          ...(typeof data.settings.autoExtractMetadata === "boolean"
            ? { autoExtractMetadata: data.settings.autoExtractMetadata }
            : {}),
          settingsUpdatedAt: now,
        }
      : state.settings;

  const queueMutations = nextSettings.cloudSyncEnabled
    ? [
        ...merged.touchedCollectionIds.map((entityId) => ({
          entityType: "collection" as const,
          entityId,
          operation: "upsert" as const,
          timestamp: now,
        })),
        ...merged.touchedItemIds.map((entityId) => ({
          entityType: "item" as const,
          entityId,
          operation: "upsert" as const,
          timestamp: now,
        })),
        ...merged.deletedCollectionIds.map((entityId) => ({
          entityType: "collection" as const,
          entityId,
          operation: "delete" as const,
          timestamp: now,
        })),
        ...merged.deletedItemIds.map((entityId) => ({
          entityType: "item" as const,
          entityId,
          operation: "delete" as const,
          timestamp: now,
        })),
      ]
    : [];

  const nextQueue =
    queueMutations.length > 0
      ? enqueueSyncMutations(state.pendingSyncQueue, queueMutations)
      : state.pendingSyncQueue;

  const summary: ImportDatabaseResult = {
    mode,
    addedCollectionCount: merged.addedCollectionCount,
    updatedCollectionCount: merged.updatedCollectionCount,
    skippedOlderCollectionCount: merged.skippedOlderCollectionCount,
    addedItemCount: merged.addedItemCount,
    updatedItemCount: merged.updatedItemCount,
    skippedOlderItemCount: merged.skippedOlderItemCount,
    totalCollections: merged.collections.length,
    totalItems: merged.items.length,
  };

  return {
    patch: {
      collections: merged.collections,
      items: merged.items,
      deletedCollections: merged.deletedCollections,
      deletedItems: merged.deletedItems,
      pendingSyncQueue: nextQueue,
      settings: nextSettings,
    },
    cancelNotificationIds,
    summary,
  };
}

function computeCloudSyncTransition(
  state: SimpanInStoreState,
  payload: ApplyCloudSyncResultPayload
) {
  const {
    collections,
    items,
    deletedCollections,
    deletedItems,
    remoteSettings,
    expectedUserId,
    syncStartedAt,
    syncedAt,
  } = payload;

  if (!state.isOnboarded || !state.settings.cloudSyncEnabled) {
    return null;
  }
  if (expectedUserId && state.cloudOwnerUserId !== expectedUserId) {
    return null;
  }

  const newerPending = state.pendingSyncQueue.filter(
    (m) => m.timestamp >= syncStartedAt
  );

  const newerColUpsertIds = new Set(
    newerPending
      .filter((m) => m.entityType === "collection" && m.operation === "upsert")
      .map((m) => m.entityId)
  );
  const newerColDeleteIds = new Set(
    newerPending
      .filter((m) => m.entityType === "collection" && m.operation === "delete")
      .map((m) => m.entityId)
  );
  const newerItemUpsertIds = new Set(
    newerPending
      .filter((m) => m.entityType === "item" && m.operation === "upsert")
      .map((m) => m.entityId)
  );
  const newerItemDeleteIds = new Set(
    newerPending
      .filter((m) => m.entityType === "item" && m.operation === "delete")
      .map((m) => m.entityId)
  );

  const localColMap = new Map(state.collections.map((c) => [c.id, c]));
  const mergedColMap = new Map(
    collections
      .filter((c) => !newerColDeleteIds.has(c.id))
      .map((c) => [c.id, c])
  );
  for (const id of newerColUpsertIds) {
    const localCol = localColMap.get(id);
    if (localCol) mergedColMap.set(id, localCol);
  }
  const finalCollections = sanitizeCollectionHierarchy(
    Array.from(mergedColMap.values())
  );

  const localDelColMap = new Map(
    state.deletedCollections.map((t) => [t.id, t])
  );
  const finalDelColMap = new Map(
    deletedCollections
      .filter((t) => !newerColUpsertIds.has(t.id))
      .map((t) => [t.id, t])
  );
  for (const id of newerColDeleteIds) {
    const localTomb = localDelColMap.get(id);
    if (localTomb) finalDelColMap.set(id, localTomb);
  }

  const cancelNotificationIds: string[] = [];
  const localItemMap = new Map(state.items.map((it) => [it.id, it]));
  const mergedItemMap = new Map(
    items
      .filter((it) => !newerItemDeleteIds.has(it.id))
      .map((it) => [it.id, it])
  );
  for (const id of newerItemUpsertIds) {
    const localItem = localItemMap.get(id);
    if (localItem) mergedItemMap.set(id, localItem);
  }

  const finalItems = Array.from(mergedItemMap.values())
    .map((mergedItem) => {
      const localItem = localItemMap.get(mergedItem.id);
      if (!localItem) return mergedItem;

      const sameSchedule =
        localItem.deadline === mergedItem.deadline &&
        localItem.reminderTiming === mergedItem.reminderTiming &&
        localItem.customReminderTime === mergedItem.customReminderTime;

      if (sameSchedule && localItem.reminderNotificationId) {
        return {
          ...mergedItem,
          reminderNotificationId: localItem.reminderNotificationId,
        };
      }

      if (!sameSchedule && localItem.reminderNotificationId) {
        cancelNotificationIds.push(localItem.reminderNotificationId);
      }

      return mergedItem;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  const finalItemIdSet = new Set(finalItems.map((it) => it.id));
  for (const localItem of state.items) {
    if (
      !finalItemIdSet.has(localItem.id) &&
      localItem.reminderNotificationId
    ) {
      cancelNotificationIds.push(localItem.reminderNotificationId);
    }
  }

  const localDelItemMap = new Map(state.deletedItems.map((t) => [t.id, t]));
  const finalDelItemMap = new Map(
    deletedItems
      .filter((t) => !newerItemUpsertIds.has(t.id))
      .map((t) => [t.id, t])
  );
  for (const id of newerItemDeleteIds) {
    const localTomb = localDelItemMap.get(id);
    if (localTomb) finalDelItemMap.set(id, localTomb);
  }

  const mergedSettings: AppSettings = {
    ...state.settings,
    ...(remoteSettings
      ? {
          ...(typeof remoteSettings.darkMode === "boolean"
            ? { darkMode: remoteSettings.darkMode }
            : {}),
          ...(remoteSettings.homeTitle
            ? { homeTitle: remoteSettings.homeTitle }
            : {}),
          ...(typeof remoteSettings.autoExtractMetadata === "boolean"
            ? { autoExtractMetadata: remoteSettings.autoExtractMetadata }
            : {}),
          ...(typeof remoteSettings.notificationsEnabled === "boolean"
            ? { notificationsEnabled: remoteSettings.notificationsEnabled }
            : {}),
          ...(typeof remoteSettings.settingsUpdatedAt === "number"
            ? { settingsUpdatedAt: remoteSettings.settingsUpdatedAt }
            : {}),
        }
      : {}),
    lastCloudSyncAt: syncedAt,
  };

  return {
    patch: {
      collections: finalCollections,
      items: finalItems,
      deletedCollections: Array.from(finalDelColMap.values()),
      deletedItems: Array.from(finalDelItemMap.values()),
      pendingSyncQueue: newerPending,
      settings: mergedSettings,
    },
    cancelNotificationIds,
    nextNotificationsEnabled:
      remoteSettings && typeof remoteSettings.notificationsEnabled === "boolean"
        ? remoteSettings.notificationsEnabled
        : null,
  };
}

export const createSyncWorkspaceSlice: SimpanInSliceCreator<
  SyncWorkspaceSlice
> = (set, get) => ({
  cloudOwnerUserId: null,
  cloudProjectUrl: null,
  pendingSyncQueue: [],

  resetToCleanDatabase: () => {
    const prevItems = get().items;

    set((state) => {
      const now = Date.now();
      if (!state.isOnboarded) {
        return buildEmptyWorkspaceSlice();
      }

      const removedCols = state.collections.filter(
        (c) => !c.isSystem && c.id !== SYSTEM_COLLECTION.id
      );

      const nextDeletedCols = recordTombstones(
        state.deletedCollections,
        removedCols.map((c) => ({ id: c.id, timestamp: now }))
      );
      const nextDeletedItems = recordTombstones(
        state.deletedItems,
        state.items.map((it) => ({ id: it.id, timestamp: now }))
      );

      const nextQueue = state.settings.cloudSyncEnabled
        ? enqueueSyncMutations(state.pendingSyncQueue, [
            ...state.items.map((it) => ({
              entityType: "item" as const,
              entityId: it.id,
              operation: "delete" as const,
              timestamp: now,
            })),
            ...removedCols.map((c) => ({
              entityType: "collection" as const,
              entityId: c.id,
              operation: "delete" as const,
              timestamp: now,
            })),
          ])
        : state.pendingSyncQueue;

      return {
        ...buildEmptyWorkspaceSlice(),
        deletedCollections: nextDeletedCols,
        deletedItems: nextDeletedItems,
        pendingSyncQueue: nextQueue,
      };
    });

    cancelLocalItemNotifications(prevItems);
    cancelUnreviewedReminder().catch(() => {});
    clearAllCachedThumbnails().catch(() => {});
  },

  loadSampleDemoData: () => {
    const now = Date.now();
    const { collections: demoCols, items: demoItems } = buildDemoSeedData(
      now,
      SYSTEM_COLLECTION
    );

    set((state) => {
      const demoColIds = new Set(demoCols.map((c) => c.id));
      const demoItemIds = new Set(demoItems.map((i) => i.id));
      const nextDeletedCols = state.deletedCollections.filter(
        (t) => !demoColIds.has(t.id)
      );
      const nextDeletedItems = state.deletedItems.filter(
        (t) => !demoItemIds.has(t.id)
      );
      const nextQueue = state.settings.cloudSyncEnabled
        ? enqueueSyncMutations(state.pendingSyncQueue, [
            ...demoCols.map((c) => ({
              entityType: "collection" as const,
              entityId: c.id,
              operation: "upsert" as const,
              timestamp: now,
            })),
            ...demoItems.map((it) => ({
              entityType: "item" as const,
              entityId: it.id,
              operation: "upsert" as const,
              timestamp: now,
            })),
          ])
        : state.pendingSyncQueue;

      return {
        collections: demoCols,
        items: demoItems,
        deletedCollections: nextDeletedCols,
        deletedItems: nextDeletedItems,
        pendingSyncQueue: nextQueue,
        sortOption: "newest",
      };
    });
  },

  importDatabase: (data) => {
    const prevState = get();
    const transition = computeImportTransition(prevState, data, Date.now());
    set(() => transition.patch);

    for (const notifId of transition.cancelNotificationIds) {
      cancelDeadlineNotification(notifId);
    }
    return transition.summary;
  },

  prepareWorkspaceForAuthenticatedUser: (userId, projectUrl) => {
    const normalizedProject = projectUrl?.trim() || null;
    const prevState = get();
    const differentOwner = Boolean(
      prevState.cloudOwnerUserId && prevState.cloudOwnerUserId !== userId
    );
    const differentProject = Boolean(
      prevState.cloudProjectUrl &&
        normalizedProject &&
        prevState.cloudProjectUrl !== normalizedProject
    );

    if (differentOwner || differentProject) {
      const prevItems = prevState.items;
      set((state) => ({
        ...buildEmptyWorkspaceSlice(),
        cloudOwnerUserId: userId,
        cloudProjectUrl: normalizedProject,
        settings: {
          ...state.settings,
          lastCloudSyncAt: null,
        },
      }));
      cancelLocalItemNotifications(prevItems);
      cancelUnreviewedReminder().catch(() => {});
      clearAllCachedThumbnails().catch(() => {});
      return;
    }

    if (
      prevState.cloudOwnerUserId === userId &&
      prevState.cloudProjectUrl === normalizedProject
    ) {
      return;
    }

    set({
      cloudOwnerUserId: userId,
      cloudProjectUrl: normalizedProject,
    });
  },

  clearLocalWorkspaceForSignOut: () => {
    const prevItems = get().items;
    set((state) => ({
      ...buildEmptyWorkspaceSlice(),
      cloudOwnerUserId: null,
      cloudProjectUrl: null,
      settings: {
        ...state.settings,
        cloudSyncEnabled: false,
        lastCloudSyncAt: null,
      },
    }));
    cancelLocalItemNotifications(prevItems);
    cancelUnreviewedReminder().catch(() => {});
    clearAllCachedThumbnails().catch(() => {});
  },

  recordQueueMutationResult: (key, result) => {
    set((state) => {
      if (result.status === "success") {
        return {
          pendingSyncQueue: markMutationSucceeded(
            state.pendingSyncQueue,
            key,
            result.syncedTimestamp
          ),
        };
      }
      return {
        pendingSyncQueue: markMutationFailed(
          state.pendingSyncQueue,
          key,
          result.attemptTimestamp,
          result.failedAt,
          result.errorMessage
        ),
      };
    });
  },

  clearPendingSyncQueue: () => {
    set({ pendingSyncQueue: [] });
  },

  setLocalReminderNotificationIds: (updates) => {
    if (updates.length === 0) return;
    const byId = new Map(updates.map((u) => [u.id, u.reminderNotificationId]));
    set((state) => ({
      items: state.items.map((it) =>
        byId.has(it.id)
          ? { ...it, reminderNotificationId: byId.get(it.id) ?? null }
          : it
      ),
    }));
  },

  clearAllLocalReminderIds: () => {
    set((state) => ({
      items: state.items.map((it) =>
        it.reminderNotificationId
          ? { ...it, reminderNotificationId: null }
          : it
      ),
    }));
  },

  applyCloudSyncResult: (payload) => {
    const transition = computeCloudSyncTransition(get(), payload);
    if (!transition) return;

    set(() => transition.patch);

    for (const notifId of transition.cancelNotificationIds) {
      cancelDeadlineNotification(notifId);
    }
    if (transition.nextNotificationsEnabled !== null) {
      syncNotificationEnabledState(transition.nextNotificationsEnabled);
    }
  },
});
