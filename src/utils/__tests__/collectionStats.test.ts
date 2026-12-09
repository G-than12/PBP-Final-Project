import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Collection, SavedItem } from "../../types/models";
import {
  computeCollectionStats,
  getMemoizedCollectionStats,
} from "../collectionStats";

function makeCol(overrides: Partial<Collection> & { id: string }): Collection {
  return {
    name: overrides.id,
    color: "#F7CB54",
    icon: "folder",
    parentId: null,
    createdAt: 1000,
    ...overrides,
  };
}

function makeItem(
  overrides: Partial<SavedItem> & { id: string; collectionId: string }
): SavedItem {
  return {
    url: `https://example.com/${overrides.id}`,
    title: overrides.id,
    description: "",
    source: "Web",
    isPinned: false,
    isReviewed: false,
    tags: [],
    notes: "",
    createdAt: 1000,
    ...overrides,
  };
}

describe("collectionStats", () => {
  it("computes item, fresh, subcollection, and workspace totals in a single pass", () => {
    const collections: Collection[] = [
      makeCol({ id: "inbox", name: "Utama", isSystem: true }),
      makeCol({ id: "work", name: "Pekerjaan" }),
      makeCol({ id: "work_ui", name: "UI", parentId: "work" }),
      makeCol({ id: "work_docs", name: "Docs", parentId: "work" }),
    ];

    const items: SavedItem[] = [
      makeItem({ id: "i1", collectionId: "inbox", isPinned: true, isReviewed: true }),
      makeItem({ id: "i2", collectionId: "work", isPinned: false, isReviewed: false }),
      makeItem({ id: "i3", collectionId: "work", isPinned: true, isReviewed: false }),
      makeItem({ id: "i4", collectionId: "work_ui", isPinned: false, isReviewed: true }),
    ];

    const stats = computeCollectionStats(collections, items);
    assert.equal(stats.totalCollections, 4);
    assert.equal(stats.totalItems, 4);
    assert.equal(stats.pinnedCount, 2);
    assert.equal(stats.reviewedCount, 2);
    assert.equal(stats.unreviewedCount, 2);

    assert.equal(stats.counts.inbox, 1);
    assert.equal(stats.counts.work, 2);
    assert.equal(stats.counts.work_ui, 1);
    assert.equal(stats.counts.work_docs, undefined);

    assert.equal(stats.freshCounts.inbox, undefined);
    assert.equal(stats.freshCounts.work, 2);
    assert.equal(stats.subcounts.work, 2);
    assert.equal(stats.subcollectionsByParent.get("work")?.length, 2);
    assert.equal(stats.collectionById.get("work_ui")?.name, "UI");
  });

  it("memoizes snapshot by (collections, items) array reference and invalidates when either changes", () => {
    const colsA = [makeCol({ id: "inbox", isSystem: true })];
    const itemsA = [makeItem({ id: "i1", collectionId: "inbox" })];

    const first = getMemoizedCollectionStats(colsA, itemsA);
    const second = getMemoizedCollectionStats(colsA, itemsA);
    assert.equal(first, second);

    const itemsB = [...itemsA, makeItem({ id: "i2", collectionId: "inbox" })];
    const third = getMemoizedCollectionStats(colsA, itemsB);
    assert.notEqual(third, first);
    assert.equal(third.totalItems, 2);

    const colsB = [...colsA, makeCol({ id: "extra" })];
    const fourth = getMemoizedCollectionStats(colsB, itemsB);
    assert.notEqual(fourth, third);
    assert.equal(fourth.totalCollections, 2);
  });
});
