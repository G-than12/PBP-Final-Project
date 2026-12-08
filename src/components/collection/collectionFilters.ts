import type { SavedItem, SortOption } from "../../types/models";

export type CollectionQuickFilterType =
  | "all"
  | "unreviewed"
  | "pinned"
  | "deadline";

export interface CollectionQuickFilterOption {
  id: CollectionQuickFilterType;
  label: string;
  count: number;
}

/**
 * Computes item badge counts for the quick filter pills of a single collection.
 */
export function buildCollectionQuickFilters(
  collectionItems: SavedItem[]
): CollectionQuickFilterOption[] {
  let unreviewedCount = 0;
  let pinnedCount = 0;
  let deadlineCount = 0;

  for (const item of collectionItems) {
    if (!item.isReviewed) unreviewedCount += 1;
    if (item.isPinned) pinnedCount += 1;
    if (item.deadline) deadlineCount += 1;
  }

  return [
    { id: "all", label: "Semua", count: collectionItems.length },
    { id: "unreviewed", label: "Baru", count: unreviewedCount },
    { id: "pinned", label: "Disematkan", count: pinnedCount },
    ...(deadlineCount > 0
      ? [{ id: "deadline" as const, label: "Tenggat", count: deadlineCount }]
      : []),
  ];
}

/**
 * Filters and sorts items belonging to a collection without mutating the source array.
 */
export function filterAndSortCollectionItems(
  collectionItems: SavedItem[],
  searchQuery: string,
  filterType: CollectionQuickFilterType,
  sortOption: SortOption
): SavedItem[] {
  const trimmedQuery = searchQuery.trim().toLowerCase();

  const result = collectionItems.filter((item) => {
    if (trimmedQuery) {
      const matchesQuery =
        item.title.toLowerCase().includes(trimmedQuery) ||
        item.url.toLowerCase().includes(trimmedQuery) ||
        item.description.toLowerCase().includes(trimmedQuery) ||
        item.tags.some((t) => t.toLowerCase().includes(trimmedQuery));
      if (!matchesQuery) return false;
    }

    if (filterType === "unreviewed") return !item.isReviewed;
    if (filterType === "pinned") return Boolean(item.isPinned);
    if (filterType === "deadline") return Boolean(item.deadline);
    return true;
  });

  if (sortOption === "newest") {
    result.sort((a, b) => b.createdAt - a.createdAt);
  } else if (sortOption === "oldest") {
    result.sort((a, b) => a.createdAt - b.createdAt);
  } else if (sortOption === "title") {
    result.sort((a, b) =>
      a.title
        .trim()
        .localeCompare(b.title.trim(), "id", { sensitivity: "base", numeric: true })
    );
  }

  return result;
}

/**
 * Computes the intersection of tags shared across all selected items.
 */
export function getCommonTagsAmongItems(selectedItems: SavedItem[]): string[] {
  if (selectedItems.length === 0) return [];
  const firstTags = selectedItems[0].tags || [];
  return firstTags.filter((tag) =>
    selectedItems.every((item) => item.tags.includes(tag))
  );
}
