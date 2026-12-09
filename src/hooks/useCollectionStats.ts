import { useMemo } from "react";
import { useSimpanInStore } from "../store/useSimpanInStore";
import {
  CollectionStatsSnapshot,
  getMemoizedCollectionStats,
} from "../utils/collectionStats";

/**
 * Subscribes to collections/items and returns reference-memoized collection statistics.
 */
export function useCollectionStats(): CollectionStatsSnapshot {
  const collections = useSimpanInStore((state) => state.collections);
  const items = useSimpanInStore((state) => state.items);

  return useMemo(
    () => getMemoizedCollectionStats(collections, items),
    [collections, items]
  );
}
