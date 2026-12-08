import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Collection } from "../../types/models";
import {
  buildCollectionDirectoryEntries,
  getCollectionBreadcrumb,
  getDescendantCollectionIds,
  getValidParentCollections,
  isValidParentChoice,
  sanitizeCollectionHierarchy,
} from "../collectionHierarchy";

const makeCol = (
  id: string,
  name: string,
  parentId: string | null = null,
  isSystem = false
): Collection => ({
  id,
  name,
  color: "#F7CB54",
  icon: "folder",
  isSystem,
  parentId,
  createdAt: 1700000000000,
});

describe("collectionHierarchy", () => {
  const rootInbox = makeCol("inbox", "Utama", null, true);
  const rootResep = makeCol("resep", "Resep", null);
  const rootTravel = makeCol("travel", "Liburan", null);
  const subPastry = makeCol("pastry", "Pastry", "resep");
  const subBread = makeCol("bread", "Roti", "pastry");

  describe("getDescendantCollectionIds", () => {
    it("returns empty set for leaf collections", () => {
      const cols = [rootInbox, rootResep, subPastry];
      const result = getDescendantCollectionIds("pastry", cols);
      assert.equal(result.size, 0);
    });

    it("collects direct and nested descendants", () => {
      const cols = [rootInbox, rootResep, subPastry, subBread];
      const result = getDescendantCollectionIds("resep", cols);
      assert.deepEqual(Array.from(result).sort(), ["bread", "pastry"]);
    });

    it("guards against cycles without infinite recursion", () => {
      const cycleA = makeCol("a", "A", "b");
      const cycleB = makeCol("b", "B", "a");
      const result = getDescendantCollectionIds("a", [cycleA, cycleB]);
      assert.deepEqual(Array.from(result).sort(), ["a", "b"]);
    });
  });

  describe("getValidParentCollections", () => {
    it("returns all root collections when creating a new collection", () => {
      const cols = [rootInbox, rootResep, subPastry, rootTravel];
      const valid = getValidParentCollections(null, cols);
      assert.deepEqual(
        valid.map((c) => c.id),
        ["inbox", "resep", "travel"]
      );
    });

    it("returns empty array if editing collection already has children", () => {
      const cols = [rootInbox, rootResep, subPastry, rootTravel];
      const valid = getValidParentCollections(rootResep, cols);
      assert.deepEqual(valid, []);
    });

    it("excludes self and subcollections when editing a leaf collection", () => {
      const cols = [rootInbox, rootResep, subPastry, rootTravel];
      const valid = getValidParentCollections(rootTravel, cols);
      assert.deepEqual(
        valid.map((c) => c.id),
        ["inbox", "resep"]
      );
    });
  });

  describe("isValidParentChoice", () => {
    const cols = [rootInbox, rootResep, subPastry, rootTravel];

    it("allows null or undefined parent (root collection)", () => {
      assert.equal(isValidParentChoice("resep", null, cols), true);
      assert.equal(isValidParentChoice("resep", undefined, cols), true);
    });

    it("rejects self-parenting", () => {
      assert.equal(isValidParentChoice("travel", "travel", cols), false);
    });

    it("rejects nesting a collection that already has children", () => {
      assert.equal(isValidParentChoice("resep", "travel", cols), false);
    });

    it("rejects nesting deeper than 1 level (subcollection as parent)", () => {
      assert.equal(isValidParentChoice("travel", "pastry", cols), false);
    });

    it("rejects unknown parent id", () => {
      assert.equal(isValidParentChoice("travel", "missing_id", cols), false);
    });

    it("allows moving a leaf collection under a valid root collection", () => {
      assert.equal(isValidParentChoice("travel", "inbox", cols), true);
    });
  });

  describe("sanitizeCollectionHierarchy", () => {
    it("returns empty array for non-array input", () => {
      assert.deepEqual(sanitizeCollectionHierarchy(null as unknown as Collection[]), []);
    });

    it("breaks self-loops and multi-node cycles by promoting to root", () => {
      const selfLoop = makeCol("self", "Self", "self");
      const cycleA = makeCol("a", "A", "b");
      const cycleB = makeCol("b", "B", "a");

      const sanitized = sanitizeCollectionHierarchy([selfLoop, cycleA, cycleB]);
      assert.equal(sanitized[0].parentId, null);
      assert.equal(sanitized[1].parentId, null);
      assert.equal(sanitized[2].parentId, null);
    });

    it("promotes orphaned subcollections whose parent is missing", () => {
      const orphan = makeCol("orphan", "Orphan", "deleted_parent");
      const sanitized = sanitizeCollectionHierarchy([rootInbox, orphan]);
      assert.equal(sanitized[1].parentId, null);
    });

    it("flattens 2-level nested subcollections to top-level root parent", () => {
      const cols = [rootResep, subPastry, subBread];
      const sanitized = sanitizeCollectionHierarchy(cols);
      const bread = sanitized.find((c) => c.id === "bread");
      assert.equal(bread?.parentId, "resep");
    });
  });

  describe("buildCollectionDirectoryEntries & getCollectionBreadcrumb", () => {
    it("orders system folder first, followed alphabetically by roots with nested subcollections directly below parents", () => {
      const film = makeCol("film", "Film", null);
      const anime = makeCol("anime", "Anime", "film");
      const docu = makeCol("docu", "Dokumenter", "film");
      const kerja = makeCol("kerja", "Kerja", "inbox");

      const entries = buildCollectionDirectoryEntries([
        anime,
        film,
        kerja,
        rootInbox,
        docu,
      ]);

      assert.deepEqual(
        entries.map((e) => `${e.depth}:${e.collection.id}:${e.isLastChild}`),
        [
          "0:inbox:false",
          "1:kerja:true",
          "0:film:false",
          "1:anime:false",
          "1:docu:true",
        ]
      );
      assert.equal(entries[1].parentName, "Utama");
      assert.equal(entries[2].childCount, 2);
    });

    it("builds parent / child breadcrumb labels cleanly", () => {
      const film = makeCol("film", "Film", null);
      const anime = makeCol("anime", "Anime", "film");

      assert.equal(
        getCollectionBreadcrumb("anime", [rootInbox, film, anime]).pathLabel,
        "Film / Anime"
      );
      assert.equal(
        getCollectionBreadcrumb("inbox", [rootInbox, film, anime]).pathLabel,
        "Utama"
      );
    });
  });
});
