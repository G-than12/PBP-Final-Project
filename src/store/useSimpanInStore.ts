import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  Collection,
  SavedItem,
  SortOption,
  AppSettings,
  SyncTombstone,
  PendingSyncMutation,
} from "../types/models";
import { FOLDER_COLORS } from "../constants/theme";
import {
  findDuplicateItemByUrl,
  preserveFormattingDescription,
} from "../utils/metadataParser";
import {
  cancelDeadlineNotification,
  cancelUnreviewedReminder,
  syncNotificationEnabledState,
} from "../utils/notificationManager";
import {
  cacheThumbnailLocally,
  clearAllCachedThumbnails,
  deleteCachedThumbnail,
} from "../utils/thumbnailCache";
import {
  isValidParentChoice,
  sanitizeCollectionHierarchy,
} from "../utils/collectionHierarchy";
import {
  enqueueSyncMutation,
  enqueueSyncMutations,
  markMutationFailed,
  markMutationSucceeded,
  recordTombstone,
  removeTombstone,
} from "../utils/syncMerge";
import {
  BackupImportMode,
  buildReplaceBackupDatabase,
  mergeBackupDatabase,
} from "../utils/backupMerge";
import { buildDemoSeedData } from "./demoSeedData";
import {
  rehydrateSimpanInStoreState,
  ssrSafeStoreStorage,
} from "./storePersistence";

export interface ImportDatabaseResult {
  mode: BackupImportMode;
  addedCollectionCount: number;
  updatedCollectionCount: number;
  skippedOlderCollectionCount: number;
  addedItemCount: number;
  updatedItemCount: number;
  skippedOlderItemCount: number;
  totalCollections: number;
  totalItems: number;
}

export const SYSTEM_COLLECTION: Collection = {
  id: "inbox",
  name: "Utama",
  color: "#8FC9FF",
  icon: "archive",
  isSystem: true,
  parentId: null,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  deletedAt: null,
};

interface SimpanInStoreState {
  isOnboarded: boolean;
  cloudOwnerUserId: string | null;
  cloudProjectUrl: string | null;
  settings: AppSettings;
  collections: Collection[];
  items: SavedItem[];
  deletedCollections: SyncTombstone[];
  deletedItems: SyncTombstone[];
  pendingSyncQueue: PendingSyncMutation[];
  sortOption: SortOption;

  // Onboarding & Preferences
  setOnboarded: (val: boolean) => void;
  setDarkMode: (enabled: boolean) => void;
  setHomeTitle: (title: [string, string]) => void;
  setCloudSync: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setLastBackupDate: (isoDate: string) => void;
  setSortOption: (option: SortOption) => void;

  // Collections (UNLIMITED)
  addCollection: (col: {
    name: string;
    color: string;
    icon: string;
    parentId?: string | null;
  }) => Collection;
  updateCollection: (id: string, updates: Partial<Collection>) => void;
  deleteCollection: (id: string) => void;
  restoreDeletedCollection: (snapshot: {
    collection: Collection;
    reparentedChildIds: string[];
    movedItemIds: string[];
  }) => void;

  // Saved Links (UNLIMITED)
  findDuplicateLink: (url: string) => SavedItem | null;
  addLink: (item: {
    url: string;
    title: string;
    description?: string;
    source?: string;
    collectionId?: string;
    isPinned?: boolean;
    tags?: string[];
    notes?: string;
    image?: string;
    author?: string;
    deadline?: number | null;
    reminderTiming?: "h3" | "h1" | "h0" | "custom" | null;
    reminderNotificationId?: string | null;
    customReminderTime?: number | null;
    allowDuplicate?: boolean;
  }) => SavedItem;
  updateLink: (id: string, updates: Partial<SavedItem>) => void;
  deleteLink: (id: string) => void;
  restoreDeletedLink: (snapshot: SavedItem) => void;
  togglePin: (id: string) => void;
  toggleReviewed: (id: string) => void;
  moveLink: (id: string, targetCollectionId: string) => void;
  moveLinks: (ids: string[], targetCollectionId: string) => void;
  addTag: (id: string, tag: string) => void;
  removeTag: (id: string, tag: string) => void;
  addTagToLinks: (ids: string[], tag: string) => void;
  removeTagFromLinks: (ids: string[], tag: string) => void;

  // Bulk & Maintenance
  markLinksReviewed: (ids: string[]) => void;
  deleteLinks: (ids: string[]) => void;
  restoreDeletedLinks: (snapshots: SavedItem[]) => void;
  resetToCleanDatabase: () => void;
  loadSampleDemoData: () => void;
  importDatabase: (data: {
    collections?: Collection[];
    items?: SavedItem[];
    settings?: Partial<AppSettings>;
    mode?: BackupImportMode;
  }) => ImportDatabaseResult;

  // Cloud Sync Queue & Reconciliation
  prepareWorkspaceForAuthenticatedUser: (
    userId: string,
    projectUrl: string | null
  ) => void;
  clearLocalWorkspaceForSignOut: () => void;
  recordQueueMutationResult: (
    key: string,
    result:
      | { status: "success"; syncedTimestamp: number }
      | {
          status: "failed";
          attemptTimestamp: number;
          failedAt: number;
          errorMessage: string;
        }
  ) => void;
  clearPendingSyncQueue: () => void;
  setLocalReminderNotificationIds: (
    updates: ReadonlyArray<{ id: string; reminderNotificationId: string | null }>
  ) => void;
  clearAllLocalReminderIds: () => void;
  applyCloudSyncResult: (payload: {
    collections: Collection[];
    items: SavedItem[];
    deletedCollections: SyncTombstone[];
    deletedItems: SyncTombstone[];
    syncStartedAt: number;
    syncedAt: number;
  }) => void;
}

function generateId(prefix = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

export const useSimpanInStore = create<SimpanInStoreState>()(
  persist(
    (set, get) => {
      const updateItemsWithSync = (
        transform: (items: SavedItem[], now: number) => {
          items: SavedItem[];
          touchedIds: string[];
        }
      ) => {
        set((state) => {
          const now = Date.now();
          const { items: nextItems, touchedIds } = transform(state.items, now);
          if (touchedIds.length === 0) {
            return { items: nextItems };
          }

          let nextDeletedItems = state.deletedItems;
          for (const touchedId of touchedIds) {
            nextDeletedItems = removeTombstone(nextDeletedItems, touchedId);
          }

          const nextQueue = state.settings.cloudSyncEnabled
            ? enqueueSyncMutations(
                state.pendingSyncQueue,
                touchedIds.map((entityId) => ({
                  entityType: "item" as const,
                  entityId,
                  operation: "upsert" as const,
                  timestamp: now,
                }))
              )
            : state.pendingSyncQueue;

          return {
            items: nextItems,
            deletedItems: nextDeletedItems,
            pendingSyncQueue: nextQueue,
          };
        });
      };

      const cancelLocalItemNotifications = (items: ReadonlyArray<SavedItem>) => {
        for (const it of items) {
          if (it.reminderNotificationId) {
            cancelDeadlineNotification(it.reminderNotificationId);
          }
        }
      };

      const buildEmptyWorkspaceSlice = () => ({
        collections: [SYSTEM_COLLECTION],
        items: [],
        deletedCollections: [],
        deletedItems: [],
        pendingSyncQueue: [],
        sortOption: "title" as SortOption,
      });

      return {
        isOnboarded: false,
        cloudOwnerUserId: null,
        cloudProjectUrl: null,
        settings: {
          darkMode: false,
          homeTitle: ["Simpan sekarang.", "Temukan kapan saja."],
          cloudSyncEnabled: false,
          autoExtractMetadata: true,
          notificationsEnabled: false,
          lastCloudSyncAt: null,
        },
        collections: [SYSTEM_COLLECTION],
        items: [],
        deletedCollections: [],
        deletedItems: [],
        pendingSyncQueue: [],
        sortOption: "title",

        setOnboarded: (val: boolean) => {
          set((state) => {
            if (val && !state.isOnboarded) {
              return {
                isOnboarded: true,
                cloudOwnerUserId: null,
                cloudProjectUrl: null,
                ...buildEmptyWorkspaceSlice(),
              };
            }
            return { isOnboarded: val };
          });
        },

        setDarkMode: (enabled) =>
          set((state) => ({
            settings: { ...state.settings, darkMode: enabled },
          })),

        setHomeTitle: (title) =>
          set((state) => ({
            settings: { ...state.settings, homeTitle: title },
          })),

        setCloudSync: (enabled) =>
          set((state) => ({
            settings: { ...state.settings, cloudSyncEnabled: enabled },
          })),

        setNotificationsEnabled: (enabled) => {
          syncNotificationEnabledState(enabled);
          set((state) => ({
            settings: { ...state.settings, notificationsEnabled: enabled },
          }));
        },

        setLastBackupDate: (isoDate) =>
          set((state) => ({
            settings: { ...state.settings, lastBackupDate: isoDate },
          })),

        setSortOption: (option) => set({ sortOption: option }),

        addCollection: ({ name, color, icon, parentId = null }) => {
          const now = Date.now();
          const newCol: Collection = {
            id: generateId("col"),
            name: name.trim(),
            color: color || FOLDER_COLORS[0],
            icon: icon || "folder",
            parentId: parentId || null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          };
          set((state) => ({
            collections: [...state.collections, newCol],
            deletedCollections: removeTombstone(state.deletedCollections, newCol.id),
            pendingSyncQueue: state.settings.cloudSyncEnabled
              ? enqueueSyncMutation(state.pendingSyncQueue, {
                  entityType: "collection",
                  entityId: newCol.id,
                  operation: "upsert",
                  timestamp: now,
                })
              : state.pendingSyncQueue,
          }));
          return newCol;
        },

        updateCollection: (id, updates) => {
          set((state) => {
            const target = state.collections.find((c) => c.id === id);
            if (!target) return {};
            const now = Date.now();
            const cleanUpdates = { ...updates };
            if (
              cleanUpdates.parentId !== undefined &&
              cleanUpdates.parentId !== null
            ) {
              if (!isValidParentChoice(id, cleanUpdates.parentId, state.collections)) {
                cleanUpdates.parentId = null;
              }
            }

            const rawUpdatedCols = state.collections.map((c) =>
              c.id === id
                ? { ...c, ...cleanUpdates, updatedAt: now, deletedAt: null }
                : c
            );
            const sanitizedCols = sanitizeCollectionHierarchy(rawUpdatedCols);
            const touchedColIds = new Set<string>([id]);
            const prevParentMap = new Map(
              rawUpdatedCols.map((c) => [c.id, c.parentId ?? null])
            );
            const finalCols = sanitizedCols.map((c) => {
              if (prevParentMap.get(c.id) !== (c.parentId ?? null)) {
                touchedColIds.add(c.id);
                return { ...c, updatedAt: now };
              }
              return c;
            });

            return {
              collections: finalCols,
              deletedCollections: removeTombstone(state.deletedCollections, id),
              pendingSyncQueue: state.settings.cloudSyncEnabled
                ? enqueueSyncMutations(
                    state.pendingSyncQueue,
                    Array.from(touchedColIds).map((colId) => ({
                      entityType: "collection" as const,
                      entityId: colId,
                      operation: "upsert" as const,
                      timestamp: now,
                    }))
                  )
                : state.pendingSyncQueue,
            };
          });
        },

        deleteCollection: (id) => {
          const { collections } = get();
          const target = collections.find((c) => c.id === id);
          if (!target || target.isSystem) return;

          set((state) => {
            const now = Date.now();
            const reparentedColIds: string[] = [];
            const movedItemIds: string[] = [];

            const updatedCols = state.collections
              .filter((c) => c.id !== id)
              .map((c) => {
                if (c.parentId === id) {
                  reparentedColIds.push(c.id);
                  return { ...c, parentId: target.parentId || null, updatedAt: now };
                }
                return c;
              });

            const updatedItems = state.items.map((it) => {
              if (it.collectionId === id) {
                movedItemIds.push(it.id);
                return {
                  ...it,
                  collectionId: SYSTEM_COLLECTION.id,
                  updatedAt: now,
                };
              }
              return it;
            });

            const nextQueue = state.settings.cloudSyncEnabled
              ? enqueueSyncMutations(state.pendingSyncQueue, [
                  ...reparentedColIds.map((colId) => ({
                    entityType: "collection" as const,
                    entityId: colId,
                    operation: "upsert" as const,
                    timestamp: now,
                  })),
                  ...movedItemIds.map((itemId) => ({
                    entityType: "item" as const,
                    entityId: itemId,
                    operation: "upsert" as const,
                    timestamp: now,
                  })),
                  {
                    entityType: "collection" as const,
                    entityId: id,
                    operation: "delete" as const,
                    timestamp: now,
                  },
                ])
              : state.pendingSyncQueue;

            return {
              collections: sanitizeCollectionHierarchy(updatedCols),
              items: updatedItems,
              deletedCollections: recordTombstone(state.deletedCollections, id, now),
              pendingSyncQueue: nextQueue,
            };
          });
        },

        restoreDeletedCollection: ({
          collection,
          reparentedChildIds,
          movedItemIds,
        }) => {
          set((state) => {
            const now = Date.now();
            if (state.collections.some((c) => c.id === collection.id)) {
              return {};
            }

            const restoredCol: Collection = {
              ...collection,
              updatedAt: now,
              deletedAt: null,
            };
            const reparentSet = new Set(reparentedChildIds);
            const movedItemSet = new Set(movedItemIds);
            const touchedColIds = [restoredCol.id];

            const nextCols = sanitizeCollectionHierarchy([
              ...state.collections.map((c) => {
                if (reparentSet.has(c.id)) {
                  touchedColIds.push(c.id);
                  return { ...c, parentId: restoredCol.id, updatedAt: now };
                }
                return c;
              }),
              restoredCol,
            ]);

            const touchedItemIds: string[] = [];
            const nextItems = state.items.map((it) => {
              if (movedItemSet.has(it.id)) {
                touchedItemIds.push(it.id);
                return { ...it, collectionId: restoredCol.id, updatedAt: now };
              }
              return it;
            });

            const nextQueue = state.settings.cloudSyncEnabled
              ? enqueueSyncMutations(state.pendingSyncQueue, [
                  ...touchedColIds.map((colId) => ({
                    entityType: "collection" as const,
                    entityId: colId,
                    operation: "upsert" as const,
                    timestamp: now,
                  })),
                  ...touchedItemIds.map((itemId) => ({
                    entityType: "item" as const,
                    entityId: itemId,
                    operation: "upsert" as const,
                    timestamp: now,
                  })),
                ])
              : state.pendingSyncQueue;

            return {
              collections: nextCols,
              items: nextItems,
              deletedCollections: removeTombstone(
                state.deletedCollections,
                restoredCol.id
              ),
              pendingSyncQueue: nextQueue,
            };
          });
        },

        findDuplicateLink: (url) => findDuplicateItemByUrl(get().items, url),

        addLink: ({
          url,
          title,
          description = "",
          source = "",
          collectionId,
          isPinned = false,
          tags = [],
          notes = "",
          image,
          author,
          deadline = null,
          reminderTiming = null,
          reminderNotificationId = null,
          customReminderTime = null,
          allowDuplicate = true,
        }) => {
          if (!allowDuplicate) {
            const existing = findDuplicateItemByUrl(get().items, url);
            if (existing) {
              return existing;
            }
          }
          const now = Date.now();
          const fallbackCol = get().collections[0]?.id || SYSTEM_COLLECTION.id;
          const newLink: SavedItem = {
            id: generateId("link"),
            url: url.trim(),
            title: title.trim() || url.trim(),
            description: preserveFormattingDescription(description.trim()),
            source: source.trim() || "Web",
            collectionId: collectionId || fallbackCol,
            isPinned,
            isReviewed: false,
            tags: tags.map((t) => t.trim().toLowerCase()).filter(Boolean),
            notes: notes.trim(),
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            image,
            author: author?.trim(),
            deadline,
            reminderTiming,
            reminderNotificationId,
            customReminderTime,
          };
          set((state) => ({
            items: [newLink, ...state.items],
            deletedItems: removeTombstone(state.deletedItems, newLink.id),
            pendingSyncQueue: state.settings.cloudSyncEnabled
              ? enqueueSyncMutation(state.pendingSyncQueue, {
                  entityType: "item",
                  entityId: newLink.id,
                  operation: "upsert",
                  timestamp: now,
                })
              : state.pendingSyncQueue,
          }));
          if (newLink.image) {
            cacheThumbnailLocally(newLink.image).catch(() => {});
          }
          return newLink;
        },

        updateLink: (id, updates) => {
          const target = get().items.find((i) => i.id === id);
          if (!target) return;
          if (target.reminderNotificationId) {
            const nextIdChanged =
              updates.reminderNotificationId !== undefined &&
              updates.reminderNotificationId !== target.reminderNotificationId;
            const deadlineClearedOrChanged =
              updates.deadline === null ||
              (updates.deadline !== undefined &&
                updates.deadline !== target.deadline);
            if (nextIdChanged || deadlineClearedOrChanged) {
              cancelDeadlineNotification(target.reminderNotificationId);
            }
          }

          const cleanUpdates = { ...updates };
          if (cleanUpdates.description !== undefined) {
            cleanUpdates.description = preserveFormattingDescription(
              cleanUpdates.description
            );
          }

          updateItemsWithSync((items, now) => ({
            items: items.map((i) =>
              i.id === id
                ? { ...i, ...cleanUpdates, updatedAt: now, deletedAt: null }
                : i
            ),
            touchedIds: [id],
          }));

          if (cleanUpdates.image && cleanUpdates.image !== target.image) {
            cacheThumbnailLocally(cleanUpdates.image).catch(() => {});
          }
        },

        deleteLink: (id) => {
          get().deleteLinks([id]);
        },

        restoreDeletedLink: (snapshot) => {
          get().restoreDeletedLinks([snapshot]);
        },

        deleteLinks: (ids) => {
          if (ids.length === 0) return;
          const idSet = new Set(ids);
          const allItems = get().items;
          const removedTargets = allItems.filter((i) => idSet.has(i.id));
          if (removedTargets.length === 0) return;

          for (const target of removedTargets) {
            if (target.reminderNotificationId) {
              cancelDeadlineNotification(target.reminderNotificationId);
            }
          }

          const remainingItems = allItems.filter((i) => !idSet.has(i.id));
          const remainingImages = new Set(
            remainingItems.map((i) => i.image).filter(Boolean)
          );
          const orphanedImages = Array.from(
            new Set(
              removedTargets
                .map((t) => t.image)
                .filter((img): img is string => Boolean(img) && !remainingImages.has(img))
            )
          );

          set((state) => {
            const now = Date.now();
            let nextDeleted = state.deletedItems;
            for (const target of removedTargets) {
              nextDeleted = recordTombstone(nextDeleted, target.id, now);
            }

            const nextQueue = state.settings.cloudSyncEnabled
              ? enqueueSyncMutations(
                  state.pendingSyncQueue,
                  removedTargets.map((target) => ({
                    entityType: "item" as const,
                    entityId: target.id,
                    operation: "delete" as const,
                    timestamp: now,
                  }))
                )
              : state.pendingSyncQueue;

            return {
              items: state.items.filter((i) => !idSet.has(i.id)),
              deletedItems: nextDeleted,
              pendingSyncQueue: nextQueue,
            };
          });

          for (const img of orphanedImages) {
            deleteCachedThumbnail(img).catch(() => {});
          }
        },

        restoreDeletedLinks: (snapshots) => {
          if (snapshots.length === 0) return;
          const restoredImages: string[] = [];

          set((state) => {
            const now = Date.now();
            const existingIds = new Set(state.items.map((i) => i.id));
            const validColIds = new Set(state.collections.map((c) => c.id));
            const nextRestored: SavedItem[] = [];
            let nextDeleted = state.deletedItems;

            for (const snapshot of snapshots) {
              if (existingIds.has(snapshot.id)) continue;
              existingIds.add(snapshot.id);
              const restored: SavedItem = {
                ...snapshot,
                collectionId: validColIds.has(snapshot.collectionId)
                  ? snapshot.collectionId
                  : SYSTEM_COLLECTION.id,
                reminderNotificationId: null,
                updatedAt: now,
                deletedAt: null,
              };
              nextRestored.push(restored);
              nextDeleted = removeTombstone(nextDeleted, restored.id);
              if (restored.image) {
                restoredImages.push(restored.image);
              }
            }

            if (nextRestored.length === 0) return {};

            const nextQueue = state.settings.cloudSyncEnabled
              ? enqueueSyncMutations(
                  state.pendingSyncQueue,
                  nextRestored.map((it) => ({
                    entityType: "item" as const,
                    entityId: it.id,
                    operation: "upsert" as const,
                    timestamp: now,
                  }))
                )
              : state.pendingSyncQueue;

            return {
              items: [...nextRestored, ...state.items].sort(
                (a, b) => b.createdAt - a.createdAt
              ),
              deletedItems: nextDeleted,
              pendingSyncQueue: nextQueue,
            };
          });

          for (const img of restoredImages) {
            cacheThumbnailLocally(img).catch(() => {});
          }
        },

        togglePin: (id) => {
          updateItemsWithSync((items, now) => {
            let found = false;
            const next = items.map((i) => {
              if (i.id !== id) return i;
              found = true;
              return { ...i, isPinned: !i.isPinned, updatedAt: now };
            });
            return { items: next, touchedIds: found ? [id] : [] };
          });
        },

        toggleReviewed: (id) => {
          updateItemsWithSync((items, now) => {
            let found = false;
            const next = items.map((i) => {
              if (i.id !== id) return i;
              found = true;
              return { ...i, isReviewed: !i.isReviewed, updatedAt: now };
            });
            return { items: next, touchedIds: found ? [id] : [] };
          });
        },

        moveLink: (id, targetCollectionId) => {
          get().moveLinks([id], targetCollectionId);
        },

        moveLinks: (ids, targetCollectionId) => {
          if (ids.length === 0) return;
          const idSet = new Set(ids);
          updateItemsWithSync((items, now) => {
            const touchedIds: string[] = [];
            const next = items.map((i) => {
              if (!idSet.has(i.id) || i.collectionId === targetCollectionId) {
                return i;
              }
              touchedIds.push(i.id);
              return { ...i, collectionId: targetCollectionId, updatedAt: now };
            });
            return { items: next, touchedIds };
          });
        },

        addTag: (id, rawTag) => {
          get().addTagToLinks([id], rawTag);
        },

        removeTag: (id, tagToRemove) => {
          get().removeTagFromLinks([id], tagToRemove);
        },

        addTagToLinks: (ids, rawTag) => {
          const clean = rawTag.trim().toLowerCase().replace(/^#+/, "");
          if (!clean || ids.length === 0) return;
          const idSet = new Set(ids);
          updateItemsWithSync((items, now) => {
            const touchedIds: string[] = [];
            const next = items.map((i) => {
              if (!idSet.has(i.id) || i.tags.includes(clean)) return i;
              touchedIds.push(i.id);
              return { ...i, tags: [...i.tags, clean], updatedAt: now };
            });
            return { items: next, touchedIds };
          });
        },

        removeTagFromLinks: (ids, tagToRemove) => {
          if (!tagToRemove || ids.length === 0) return;
          const idSet = new Set(ids);
          updateItemsWithSync((items, now) => {
            const touchedIds: string[] = [];
            const next = items.map((i) => {
              if (!idSet.has(i.id) || !i.tags.includes(tagToRemove)) return i;
              touchedIds.push(i.id);
              return {
                ...i,
                tags: i.tags.filter((t) => t !== tagToRemove),
                updatedAt: now,
              };
            });
            return { items: next, touchedIds };
          });
        },

        markLinksReviewed: (ids) => {
          const idSet = new Set(ids);
          updateItemsWithSync((items, now) => {
            const touchedIds: string[] = [];
            const next = items.map((i) => {
              if (!idSet.has(i.id) || i.isReviewed) return i;
              touchedIds.push(i.id);
              return { ...i, isReviewed: true, updatedAt: now };
            });
            return { items: next, touchedIds };
          });
        },

        resetToCleanDatabase: () => {
          set((state) => {
            const now = Date.now();
            cancelLocalItemNotifications(state.items);

            if (!state.isOnboarded) {
              return buildEmptyWorkspaceSlice();
            }

            const removedCols = state.collections.filter(
              (c) => !c.isSystem && c.id !== SYSTEM_COLLECTION.id
            );

            let nextDeletedCols = state.deletedCollections;
            for (const c of removedCols) {
              nextDeletedCols = recordTombstone(nextDeletedCols, c.id, now);
            }

            let nextDeletedItems = state.deletedItems;
            for (const it of state.items) {
              nextDeletedItems = recordTombstone(nextDeletedItems, it.id, now);
            }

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
          const mode: BackupImportMode = data.mode ?? "merge";
          let summary: ImportDatabaseResult = {
            mode,
            addedCollectionCount: 0,
            updatedCollectionCount: 0,
            skippedOlderCollectionCount: 0,
            addedItemCount: 0,
            updatedItemCount: 0,
            skippedOlderItemCount: 0,
            totalCollections: 0,
            totalItems: 0,
          };

          set((state) => {
            const now = Date.now();
            const backupCols = Array.isArray(data.collections)
              ? data.collections
              : [];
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

            // Cancel any local scheduled reminder IDs that were removed or invalidated
            const nextItemById = new Map(merged.items.map((it) => [it.id, it]));
            for (const localItem of state.items) {
              if (!localItem.reminderNotificationId) continue;
              const nextItem = nextItemById.get(localItem.id);
              if (
                !nextItem ||
                nextItem.reminderNotificationId !== localItem.reminderNotificationId
              ) {
                cancelDeadlineNotification(localItem.reminderNotificationId);
              }
            }

            // Preserve device-critical settings in merge mode; in replace mode apply safe preferences only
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

            summary = {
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
              collections: merged.collections,
              items: merged.items,
              deletedCollections: merged.deletedCollections,
              deletedItems: merged.deletedItems,
              pendingSyncQueue: nextQueue,
              settings: nextSettings,
            };
          });

          return summary;
        },

        prepareWorkspaceForAuthenticatedUser: (userId, projectUrl) => {
          const normalizedProject = projectUrl?.trim() || null;
          let shouldClearThumbnails = false;

          set((state) => {
            const differentOwner = Boolean(
              state.cloudOwnerUserId && state.cloudOwnerUserId !== userId
            );
            const differentProject = Boolean(
              state.cloudProjectUrl &&
                normalizedProject &&
                state.cloudProjectUrl !== normalizedProject
            );

            if (differentOwner || differentProject) {
              cancelLocalItemNotifications(state.items);
              shouldClearThumbnails = true;
              return {
                ...buildEmptyWorkspaceSlice(),
                cloudOwnerUserId: userId,
                cloudProjectUrl: normalizedProject,
                settings: {
                  ...state.settings,
                  lastCloudSyncAt: null,
                },
              };
            }

            if (
              state.cloudOwnerUserId === userId &&
              state.cloudProjectUrl === normalizedProject
            ) {
              return {};
            }

            return {
              cloudOwnerUserId: userId,
              cloudProjectUrl: normalizedProject,
            };
          });

          if (shouldClearThumbnails) {
            cancelUnreviewedReminder().catch(() => {});
            clearAllCachedThumbnails().catch(() => {});
          }
        },

        clearLocalWorkspaceForSignOut: () => {
          set((state) => {
            cancelLocalItemNotifications(state.items);
            return {
              ...buildEmptyWorkspaceSlice(),
              cloudOwnerUserId: null,
              cloudProjectUrl: null,
              settings: {
                ...state.settings,
                cloudSyncEnabled: false,
                lastCloudSyncAt: null,
              },
            };
          });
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

        applyCloudSyncResult: ({
          collections,
          items,
          deletedCollections,
          deletedItems,
          syncStartedAt,
          syncedAt,
        }) => {
          set((state) => {
            const newerPending = state.pendingSyncQueue.filter(
              (m) => m.timestamp > syncStartedAt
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
                  cancelDeadlineNotification(localItem.reminderNotificationId);
                }

                return mergedItem;
              })
              .sort((a, b) => b.createdAt - a.createdAt);

            const finalItemIdSet = new Set(finalItems.map((it) => it.id));
            for (const localItem of state.items) {
              if (!finalItemIdSet.has(localItem.id) && localItem.reminderNotificationId) {
                cancelDeadlineNotification(localItem.reminderNotificationId);
              }
            }

            const localDelItemMap = new Map(
              state.deletedItems.map((t) => [t.id, t])
            );
            const finalDelItemMap = new Map(
              deletedItems
                .filter((t) => !newerItemUpsertIds.has(t.id))
                .map((t) => [t.id, t])
            );
            for (const id of newerItemDeleteIds) {
              const localTomb = localDelItemMap.get(id);
              if (localTomb) finalDelItemMap.set(id, localTomb);
            }

            return {
              collections: finalCollections,
              items: finalItems,
              deletedCollections: Array.from(finalDelColMap.values()),
              deletedItems: Array.from(finalDelItemMap.values()),
              pendingSyncQueue: newerPending,
              settings: {
                ...state.settings,
                lastCloudSyncAt: syncedAt,
              },
            };
          });
        },
      };
    },
    {
      name: "simpanin_app_store_v2",
      storage: createJSONStorage(() => ssrSafeStoreStorage),
      onRehydrateStorage: () => (state) => {
        rehydrateSimpanInStoreState(state, SYSTEM_COLLECTION);
      },
    }
  )
);
