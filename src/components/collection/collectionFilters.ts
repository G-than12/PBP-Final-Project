import type { SavedItem, SortOption } from "../../types/models";
import { countUrgentDeadlines } from "../../utils/deadlineNumberDetector";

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

export interface CollectionFilterDockTab {
  id: CollectionQuickFilterType;
  label: string;
  count: number;
  hasUrgent?: boolean;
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
 * Builds collection filter tabs for the compact expanding dock without numeric pill clutter.
 */
export function buildCollectionFilterTabs(
  collectionItems: SavedItem[],
  now: number = Date.now()
): CollectionFilterDockTab[] {
  let unreviewedCount = 0;
  let pinnedCount = 0;
  let deadlineCount = 0;

  for (const item of collectionItems) {
    if (!item.isReviewed) unreviewedCount += 1;
    if (item.isPinned) pinnedCount += 1;
    if (item.deadline) deadlineCount += 1;
  }

  const hasUrgentDeadline =
    deadlineCount > 0 && countUrgentDeadlines(collectionItems, now) > 0;

  return [
    { id: "all", label: "Semua", count: collectionItems.length },
    { id: "unreviewed", label: "Baru", count: unreviewedCount },
    { id: "pinned", label: "Disematkan", count: pinnedCount },
    ...(deadlineCount > 0
      ? [
          {
            id: "deadline" as const,
            label: "Tenggat",
            count: deadlineCount,
            hasUrgent: hasUrgentDeadline,
          },
        ]
      : []),
  ];
}

/**
 * Formats the concise section heading below the filter dock based on active filter/search.
 */
export function getCollectionItemsHeading(
  filterType: CollectionQuickFilterType,
  displayedCount: number,
  searchQuery: string
): string {
  if (searchQuery.trim().length > 0) {
    return `${displayedCount} HASIL`;
  }
  switch (filterType) {
    case "unreviewed":
      return `${displayedCount} BARU`;
    case "pinned":
      return `${displayedCount} DISEMATKAN`;
    case "deadline":
      return `${displayedCount} TENGGAT`;
    case "all":
    default:
      return `${displayedCount} SIMPANAN`;
  }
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
 * Computes the intersection of tags shared across all selected items in O(sum(tags)).
 */
export function getCommonTagsAmongItems(selectedItems: SavedItem[]): string[] {
  if (selectedItems.length === 0) return [];
  if (selectedItems.length === 1) {
    return Array.from(new Set(selectedItems[0].tags || []));
  }

  const tagCounts = new Map<string, number>();
  for (const item of selectedItems) {
    const uniqueItemTags = new Set(item.tags || []);
    for (const tag of uniqueItemTags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const firstUniqueTags = Array.from(new Set(selectedItems[0].tags || []));
  return firstUniqueTags.filter(
    (tag) => tagCounts.get(tag) === selectedItems.length
  );
}
