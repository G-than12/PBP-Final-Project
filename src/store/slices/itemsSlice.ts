import type { SavedItem } from "../../types/models";
import {
  findDuplicateItemByUrl,
  preserveFormattingDescription,
} from "../../utils/metadataParser";
import { cancelDeadlineNotification } from "../../utils/notificationManager";
import {
  enqueueSyncMutations,
  recordTombstones,
  removeTombstone,
  removeTombstones,
} from "../../utils/syncMerge";
import {
  cacheThumbnailLocally,
  deleteCachedThumbnail,
} from "../../utils/thumbnailCache";
import {
  ItemsSlice,
  SimpanInSliceCreator,
  SYSTEM_COLLECTION,
  cancelLocalItemNotifications,
  generateId,
} from "./types";

export const createItemsSlice: SimpanInSliceCreator<ItemsSlice> = (
  set,
  get
) => {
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

      const nextDeletedItems = removeTombstones(state.deletedItems, touchedIds);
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

  return {
    items: [],
    deletedItems: [],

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
          ? enqueueSyncMutations(state.pendingSyncQueue, [
              {
                entityType: "item",
                entityId: newLink.id,
                operation: "upsert",
                timestamp: now,
              },
            ])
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

      cancelLocalItemNotifications(removedTargets);

      const remainingItems = allItems.filter((i) => !idSet.has(i.id));
      const remainingImages = new Set(
        remainingItems.map((i) => i.image).filter(Boolean)
      );
      const orphanedImages = Array.from(
        new Set(
          removedTargets
            .map((t) => t.image)
            .filter(
              (img): img is string => Boolean(img) && !remainingImages.has(img)
            )
        )
      );

      set((state) => {
        const now = Date.now();
        const nextDeleted = recordTombstones(
          state.deletedItems,
          removedTargets.map((target) => ({ id: target.id, timestamp: now }))
        );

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
      const prevExistingIds = new Set(get().items.map((i) => i.id));
      const candidateRestoredIds = new Set<string>();
      const candidateImages: string[] = [];
      for (const snapshot of snapshots) {
        if (!prevExistingIds.has(snapshot.id) && !candidateRestoredIds.has(snapshot.id)) {
          candidateRestoredIds.add(snapshot.id);
          if (snapshot.image) {
            candidateImages.push(snapshot.image);
          }
        }
      }
      if (candidateRestoredIds.size === 0) return;

      set((state) => {
        const now = Date.now();
        const existingIds = new Set(state.items.map((i) => i.id));
        const validColIds = new Set(state.collections.map((c) => c.id));
        const nextRestored: SavedItem[] = [];
        const restoredIds: string[] = [];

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
          restoredIds.push(restored.id);
        }

        if (nextRestored.length === 0) return {};

        const nextDeleted = removeTombstones(state.deletedItems, restoredIds);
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

      for (const img of candidateImages) {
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
      if (ids.length === 0) return;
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
  };
};
