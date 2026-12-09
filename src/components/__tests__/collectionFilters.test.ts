import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { SavedItem } from "../../types/models";
import {
  buildCollectionFilterTabs,
  buildCollectionQuickFilters,
  filterAndSortCollectionItems,
  getCollectionItemsHeading,
  getCommonTagsAmongItems,
} from "../collection/collectionFilters";

function makeItem(overrides: Partial<SavedItem> = {}): SavedItem {
  return {
    id: overrides.id ?? "item_1",
    url: overrides.url ?? "https://example.com/post",
    title: overrides.title ?? "Contoh Artikel",
    description: overrides.description ?? "Ringkasan singkat",
    source: overrides.source ?? "Web",
    collectionId: overrides.collectionId ?? "col_1",
    isPinned: overrides.isPinned ?? false,
    isReviewed: overrides.isReviewed ?? false,
    tags: overrides.tags ?? [],
    notes: overrides.notes ?? "",
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
    deletedAt: null,
    deadline: overrides.deadline ?? null,
  };
}

describe("collectionFilters", () => {
  it("builds quick filter counts and hides Tenggat chip when no deadlines exist", () => {
    const items = [
      makeItem({ id: "1", isPinned: true, isReviewed: true }),
      makeItem({ id: "2", isPinned: false, isReviewed: false }),
    ];

    const filters = buildCollectionQuickFilters(items);
    assert.deepEqual(filters, [
      { id: "all", label: "Semua", count: 2 },
      { id: "unreviewed", label: "Baru", count: 1 },
      { id: "pinned", label: "Disematkan", count: 1 },
    ]);
  });

  it("includes Tenggat chip count when at least one item has a deadline", () => {
    const items = [
      makeItem({ id: "1", deadline: 1700000000000, isReviewed: true }),
      makeItem({ id: "2", isReviewed: false }),
    ];

    const filters = buildCollectionQuickFilters(items);
    assert.equal(filters.length, 4);
    assert.deepEqual(filters[3], { id: "deadline", label: "Tenggat", count: 1 });
  });

  it("filters by query across title, url, description, and tags without mutating source", () => {
    const items = [
      makeItem({
        id: "a",
        title: "Panduan React Native",
        tags: ["mobile"],
        createdAt: 100,
      }),
      makeItem({
        id: "b",
        title: "Resep Nasi Goreng",
        description: "Menu sarapan favorit",
        tags: ["masak", "kuliner"],
        createdAt: 300,
      }),
      makeItem({
        id: "c",
        url: "https://github.com/expo/expo",
        title: "Expo Docs",
        createdAt: 200,
      }),
    ];
    const snapshotOrder = items.map((it) => it.id);

    assert.deepEqual(
      filterAndSortCollectionItems(items, "kuliner", "all", "newest").map(
        (it) => it.id
      ),
      ["b"]
    );
    assert.deepEqual(
      filterAndSortCollectionItems(items, "sarapan", "all", "newest").map(
        (it) => it.id
      ),
      ["b"]
    );
    assert.deepEqual(
      filterAndSortCollectionItems(items, "expo", "all", "oldest").map(
        (it) => it.id
      ),
      ["c"]
    );
    assert.deepEqual(
      filterAndSortCollectionItems(items, "", "all", "title").map(
        (it) => it.id
      ),
      ["c", "a", "b"]
    );
    assert.deepEqual(
      items.map((it) => it.id),
      snapshotOrder
    );
  });

  it("applies unreviewed, pinned, and deadline filters accurately", () => {
    const items = [
      makeItem({ id: "1", isPinned: true, isReviewed: true, deadline: 5000 }),
      makeItem({ id: "2", isPinned: false, isReviewed: false }),
      makeItem({ id: "3", isPinned: true, isReviewed: false, deadline: 9000 }),
    ];

    assert.deepEqual(
      filterAndSortCollectionItems(items, "", "unreviewed", "newest").map(
        (it) => it.id
      ),
      ["2", "3"]
    );
    assert.deepEqual(
      filterAndSortCollectionItems(items, "", "pinned", "newest").map(
        (it) => it.id
      ),
      ["1", "3"]
    );
    assert.deepEqual(
      filterAndSortCollectionItems(items, "", "deadline", "oldest").map(
        (it) => it.id
      ),
      ["1", "3"]
    );
  });

  it("computes common intersecting tags across selected items", () => {
    const items = [
      makeItem({ id: "1", tags: ["resep", "mudah", "cepat"] }),
      makeItem({ id: "2", tags: ["mudah", "malam"] }),
      makeItem({ id: "3", tags: ["cepat", "mudah"] }),
    ];

    assert.deepEqual(getCommonTagsAmongItems([]), []);
    assert.deepEqual(getCommonTagsAmongItems(items), ["mudah"]);
  });

  it("builds filter dock tabs with urgent deadline flag and contextual headings", () => {
    const now = new Date(2026, 11, 9, 10, 0, 0).getTime();
    const soonDeadline = now + 24 * 60 * 60 * 1000;
    const farDeadline = now + 10 * 24 * 60 * 60 * 1000;

    const noDeadlineItems = [
      makeItem({ id: "1", isPinned: false, isReviewed: true }),
      makeItem({ id: "2", isPinned: true, isReviewed: false }),
    ];
    assert.deepEqual(buildCollectionFilterTabs(noDeadlineItems, now), [
      { id: "all", label: "Semua", count: 2 },
      { id: "unreviewed", label: "Baru", count: 1 },
      { id: "pinned", label: "Disematkan", count: 1 },
    ]);

    const urgentItems = [
      makeItem({ id: "1", deadline: soonDeadline, isReviewed: true }),
      makeItem({ id: "2", isReviewed: false }),
    ];
    assert.deepEqual(buildCollectionFilterTabs(urgentItems, now), [
      { id: "all", label: "Semua", count: 2 },
      { id: "unreviewed", label: "Baru", count: 1 },
      { id: "pinned", label: "Disematkan", count: 0 },
      { id: "deadline", label: "Tenggat", count: 1, hasUrgent: true },
    ]);

    const nonUrgentItems = [
      makeItem({ id: "1", deadline: farDeadline, isReviewed: true }),
    ];
    assert.equal(buildCollectionFilterTabs(nonUrgentItems, now)[3]?.hasUrgent, false);

    assert.equal(getCollectionItemsHeading("all", 5, ""), "5 SIMPANAN");
    assert.equal(getCollectionItemsHeading("unreviewed", 2, ""), "2 BARU");
    assert.equal(getCollectionItemsHeading("pinned", 1, ""), "1 DISEMATKAN");
    assert.equal(getCollectionItemsHeading("deadline", 3, ""), "3 TENGGAT");
    assert.equal(getCollectionItemsHeading("pinned", 1, "resep"), "1 HASIL");
  });
});
