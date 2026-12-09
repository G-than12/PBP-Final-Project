import { FOLDER_COLORS } from "../../constants/theme";
import type { Collection } from "../../types/models";
import {
  isValidParentChoice,
  sanitizeCollectionHierarchy,
} from "../../utils/collectionHierarchy";
import {
  enqueueSyncMutations,
  recordTombstone,
  removeTombstone,
} from "../../utils/syncMerge";
import {
  CollectionsSlice,
  SimpanInSliceCreator,
  SYSTEM_COLLECTION,
  generateId,
} from "./types";

export const createCollectionsSlice: SimpanInSliceCreator<CollectionsSlice> = (
  set,
  get
) => ({
  collections: [SYSTEM_COLLECTION],
  deletedCollections: [],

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
        ? enqueueSyncMutations(state.pendingSyncQueue, [
            {
              entityType: "collection",
              entityId: newCol.id,
              operation: "upsert",
              timestamp: now,
            },
          ])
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
        if (
          !isValidParentChoice(id, cleanUpdates.parentId, state.collections)
        ) {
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
    const target = get().collections.find((c) => c.id === id);
    if (!target || target.isSystem) return;

    set((state) => {
      const currentTarget = state.collections.find((c) => c.id === id);
      if (!currentTarget || currentTarget.isSystem) return {};

      const now = Date.now();
      const reparentedColIds: string[] = [];
      const movedItemIds: string[] = [];

      const updatedCols = state.collections
        .filter((c) => c.id !== id)
        .map((c) => {
          if (c.parentId === id) {
            reparentedColIds.push(c.id);
            return {
              ...c,
              parentId: currentTarget.parentId || null,
              updatedAt: now,
            };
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
});
