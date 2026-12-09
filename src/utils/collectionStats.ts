import type { Collection, SavedItem } from "../types/models";

export interface CollectionStatsSnapshot {
  collectionById: Map<string, Collection>;
  itemCountByCollection: Map<string, number>;
  freshCountByCollection: Map<string, number>;
  subcollectionCountByParent: Map<string, number>;
  subcollectionsByParent: Map<string, Collection[]>;
  /** Plain-record view kept ergonomic for direct lookup in folder grids */
  counts: Record<string, number>;
  subcounts: Record<string, number>;
  freshCounts: Record<string, number>;
  totalCollections: number;
  totalItems: number;
  unreviewedCount: number;
  pinnedCount: number;
  reviewedCount: number;
}

const statsCache = new WeakMap<
  readonly Collection[],
  WeakMap<readonly SavedItem[], CollectionStatsSnapshot>
>();

/**
 * Aggregates collection & workspace counts in a single O(C + I) pass.
 */
export function computeCollectionStats(
  collections: readonly Collection[],
  items: readonly SavedItem[]
): CollectionStatsSnapshot {
  const collectionById = new Map<string, Collection>();
  const subcollectionCountByParent = new Map<string, number>();
  const subcollectionsByParent = new Map<string, Collection[]>();
  const subcounts: Record<string, number> = {};

  for (const col of collections) {
    collectionById.set(col.id, col);
    if (col.parentId) {
      const nextSubCount = (subcollectionCountByParent.get(col.parentId) ?? 0) + 1;
      subcollectionCountByParent.set(col.parentId, nextSubCount);
      subcounts[col.parentId] = nextSubCount;

      const list = subcollectionsByParent.get(col.parentId);
      if (list) {
        list.push(col);
      } else {
        subcollectionsByParent.set(col.parentId, [col]);
      }
    }
  }

  const itemCountByCollection = new Map<string, number>();
  const freshCountByCollection = new Map<string, number>();
  const counts: Record<string, number> = {};
  const freshCounts: Record<string, number> = {};
  let unreviewedCount = 0;
  let pinnedCount = 0;
  let reviewedCount = 0;

  for (const item of items) {
    const nextCount = (itemCountByCollection.get(item.collectionId) ?? 0) + 1;
    itemCountByCollection.set(item.collectionId, nextCount);
    counts[item.collectionId] = nextCount;

    if (item.isPinned) {
      pinnedCount += 1;
    }
    if (item.isReviewed) {
      reviewedCount += 1;
    } else {
      unreviewedCount += 1;
      const nextFresh = (freshCountByCollection.get(item.collectionId) ?? 0) + 1;
      freshCountByCollection.set(item.collectionId, nextFresh);
      freshCounts[item.collectionId] = nextFresh;
    }
  }

  return {
    collectionById,
    itemCountByCollection,
    freshCountByCollection,
    subcollectionCountByParent,
    subcollectionsByParent,
    counts,
    subcounts,
    freshCounts,
    totalCollections: collections.length,
    totalItems: items.length,
    unreviewedCount,
    pinnedCount,
    reviewedCount,
  };
}

/**
 * Memoizes collection statistics by `(collections, items)` array identity across screens.
 */
export function getMemoizedCollectionStats(
  collections: readonly Collection[],
  items: readonly SavedItem[]
): CollectionStatsSnapshot {
  let byItems = statsCache.get(collections);
  if (!byItems) {
    byItems = new WeakMap();
    statsCache.set(collections, byItems);
  }
  const cached = byItems.get(items);
  if (cached) {
    return cached;
  }
  const computed = computeCollectionStats(collections, items);
  byItems.set(items, computed);
  return computed;
}
