import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Collection, SavedItem, SyncTombstone } from "../../types/models";
import {
  buildReplaceBackupDatabase,
  mergeBackupDatabase,
  parseBackupJson,
} from "../backupMerge";
import { recordTombstone } from "../syncMerge";

const SYS_COL: Collection = {
  id: "inbox",
  name: "Utama",
  color: "#8FC9FF",
  icon: "archive",
  isSystem: true,
  parentId: null,
  createdAt: 1000,
  updatedAt: 1000,
  deletedAt: null,
};

function makeCollection(
  overrides: Partial<Collection> & { id: string }
): Collection {
  return {
    name: overrides.id,
    color: "#FFE7A3",
    icon: "folder",
    isSystem: false,
    parentId: null,
    createdAt: 1000,
    ...overrides,
  };
}

function makeItem(overrides: Partial<SavedItem> & { id: string }): SavedItem {
  return {
    url: `https://example.com/${overrides.id}`,
    title: overrides.id,
    description: "",
    source: "Web",
    collectionId: "inbox",
    isPinned: false,
    isReviewed: false,
    tags: [],
    notes: "",
    createdAt: 1000,
    ...overrides,
  };
}

describe("backupMerge", () => {
  describe("parseBackupJson", () => {
    it("parses valid backup payload, deduplicates IDs by updatedAt, and strips foreign notification IDs", () => {
      const json = JSON.stringify({
        app: "SimpanIn",
        version: "2.0.0",
        exportedAt: "2026-12-01T10:00:00.000Z",
        settings: {
          darkMode: true,
          homeTitle: ["Judul A", "Sub B"],
          cloudSyncEnabled: false,
        },
        collections: [
          { id: "col_1", name: "Old Name", createdAt: 1000, updatedAt: 1500 },
          { id: "col_1", name: "Newer Name", createdAt: 1000, updatedAt: 2500 },
          { invalid: true },
        ],
        items: [
          {
            id: "item_1",
            url: "https://example.com/1",
            title: "Item 1",
            collectionId: "col_1",
            createdAt: 1000,
            updatedAt: 2000,
            tags: ["work", "work", "dev"],
            reminderNotificationId: "foreign-notif-123",
            deadline: "2026-12-15T12:00:00.000Z",
          },
        ],
      });

      const parsed = parseBackupJson(json, SYS_COL, 5000);
      assert.equal(parsed.collections.length, 1);
      assert.equal(parsed.collections[0].name, "Newer Name");
      assert.equal(parsed.items.length, 1);
      assert.deepEqual(parsed.items[0].tags, ["work", "dev"]);
      assert.equal(parsed.items[0].reminderNotificationId, null);
      assert.equal(
        parsed.items[0].deadline,
        Date.parse("2026-12-15T12:00:00.000Z")
      );
      assert.equal(parsed.settings.darkMode, true);
    });

    it("throws descriptive errors on malformed JSON, foreign app, or missing collections array", () => {
      assert.throws(() => parseBackupJson("{invalid json", SYS_COL), /JSON/);
      assert.throws(
        () => parseBackupJson(JSON.stringify({ app: "OtherApp", collections: [] }), SYS_COL),
        /bukan berasal dari SimpanIn/
      );
      assert.throws(
        () => parseBackupJson(JSON.stringify({ version: "99.0.0", collections: [] }), SYS_COL),
        /Versi berkas/
      );
      assert.throws(
        () => parseBackupJson(JSON.stringify({ items: [] }), SYS_COL),
        /Koleksi tidak ditemukan/
      );
    });

    it("filters unsafe backup URLs, SVG images, path-traversal IDs, and clamps future updatedAt", () => {
      const json = JSON.stringify({
        app: "SimpanIn",
        version: "2.0.0",
        collections: [
          { id: "../bad_col", name: "Bad", createdAt: 1000 },
          { id: "col_ok", name: "Valid", createdAt: 1000, updatedAt: 99_999_999 },
        ],
        items: [
          { id: "../evil", url: "https://example.com/1", collectionId: "col_ok" },
          { id: "it_js", url: "javascript:alert(1)", collectionId: "col_ok" },
          {
            id: "it_good",
            url: "https://example.com/safe",
            image: "data:image/svg+xml,<svg/>",
            collectionId: "col_ok",
            createdAt: 1000,
            updatedAt: 9e15,
          },
        ],
      });

      const parsed = parseBackupJson(json, SYS_COL, 10_000);
      assert.deepEqual(
        parsed.collections.map((c) => c.id),
        ["col_ok"]
      );
      assert.ok((parsed.collections[0].updatedAt ?? 0) <= 10_000 + 5 * 60 * 1000);
      assert.deepEqual(
        parsed.items.map((i) => i.id),
        ["it_good"]
      );
      assert.equal(parsed.items[0].image, undefined);
      assert.ok((parsed.items[0].updatedAt ?? 0) <= 10_000 + 5 * 60 * 1000);
    });
  });

  describe("mergeBackupDatabase", () => {
    it("preserves newer local items/collections and keeps local-only data when importing older backup", () => {
      const localCols = [
        SYS_COL,
        makeCollection({ id: "col_shared", name: "Local New", updatedAt: 5000 }),
        makeCollection({ id: "col_local_only", name: "Created Later", updatedAt: 8000 }),
      ];
      const localItems = [
        makeItem({
          id: "item_shared",
          title: "Edited Today",
          collectionId: "col_shared",
          updatedAt: 6000,
          reminderNotificationId: "local-notif-1",
        }),
        makeItem({
          id: "item_local_only",
          title: "Saved After Backup",
          collectionId: "col_local_only",
          updatedAt: 9000,
        }),
      ];

      const backupCols = [
        SYS_COL,
        makeCollection({ id: "col_shared", name: "Old Backup Name", updatedAt: 2000 }),
        makeCollection({ id: "col_backup_only", name: "Restored Folder", updatedAt: 1500 }),
      ];
      const backupItems = [
        makeItem({
          id: "item_shared",
          title: "Old Backup Title",
          collectionId: "col_shared",
          updatedAt: 2000,
        }),
        makeItem({
          id: "item_backup_only",
          title: "Recovered Link",
          collectionId: "col_backup_only",
          updatedAt: 1500,
        }),
      ];

      const merged = mergeBackupDatabase({
        localCollections: localCols,
        localItems,
        localDeletedCollections: [],
        localDeletedItems: [],
        backupCollections: backupCols,
        backupItems,
        systemCollection: SYS_COL,
        now: 10_000,
      });

      assert.equal(merged.collections.length, 4);
      assert.equal(
        merged.collections.find((c) => c.id === "col_shared")?.name,
        "Local New"
      );
      assert.equal(
        merged.collections.some((c) => c.id === "col_local_only"),
        true
      );
      assert.equal(
        merged.collections.some((c) => c.id === "col_backup_only"),
        true
      );

      assert.equal(merged.items.length, 3);
      const sharedItem = merged.items.find((i) => i.id === "item_shared");
      assert.equal(sharedItem?.title, "Edited Today");
      assert.equal(sharedItem?.reminderNotificationId, "local-notif-1");
      assert.equal(merged.addedItemCount, 1);
      assert.equal(merged.updatedItemCount, 0);
      assert.equal(merged.skippedOlderItemCount, 1);
      assert.deepEqual(merged.touchedItemIds, ["item_backup_only"]);
    });

    it("applies newer backup edits and preserves local notification ID only when schedule matches", () => {
      const localItems = [
        makeItem({
          id: "it_same_sched",
          title: "Old",
          updatedAt: 1000,
          deadline: 50_000,
          reminderTiming: "h1",
          reminderNotificationId: "keep-me",
        }),
        makeItem({
          id: "it_changed_sched",
          title: "Old Sched",
          updatedAt: 1000,
          deadline: 50_000,
          reminderTiming: "h1",
          reminderNotificationId: "invalidate-me",
        }),
      ];
      const backupItems = [
        makeItem({
          id: "it_same_sched",
          title: "Updated",
          updatedAt: 3000,
          deadline: 50_000,
          reminderTiming: "h1",
        }),
        makeItem({
          id: "it_changed_sched",
          title: "Updated Sched",
          updatedAt: 3000,
          deadline: 90_000,
          reminderTiming: "h3",
        }),
      ];

      const merged = mergeBackupDatabase({
        localCollections: [SYS_COL],
        localItems,
        localDeletedCollections: [],
        localDeletedItems: [],
        backupCollections: [SYS_COL],
        backupItems,
        systemCollection: SYS_COL,
        now: 5000,
      });

      assert.equal(
        merged.items.find((i) => i.id === "it_same_sched")?.reminderNotificationId,
        "keep-me"
      );
      assert.equal(
        merged.items.find((i) => i.id === "it_changed_sched")?.reminderNotificationId,
        null
      );
      assert.equal(merged.updatedItemCount, 2);
    });

    it("revives previously deleted items from backup and bumps updatedAt above local tombstone", () => {
      const tombstones: SyncTombstone[] = recordTombstone([], "item_deleted", 4000);
      const merged = mergeBackupDatabase({
        localCollections: [SYS_COL],
        localItems: [],
        localDeletedCollections: [],
        localDeletedItems: tombstones,
        backupCollections: [SYS_COL],
        backupItems: [
          makeItem({
            id: "item_deleted",
            title: "Recovered",
            updatedAt: 1000,
            collectionId: "missing_col",
          }),
        ],
        systemCollection: SYS_COL,
        now: 8000,
      });

      assert.equal(merged.items.length, 1);
      assert.equal(merged.items[0].collectionId, "inbox");
      assert.equal(merged.items[0].updatedAt, 8000);
      assert.equal(merged.deletedItems.length, 0);
      assert.deepEqual(merged.touchedItemIds, ["item_deleted"]);
    });
  });

  describe("buildReplaceBackupDatabase", () => {
    it("replaces local entities and creates tombstones for removed local collections and items", () => {
      const replaced = buildReplaceBackupDatabase({
        localCollections: [
          SYS_COL,
          makeCollection({ id: "col_old_local", name: "Old Local" }),
        ],
        localItems: [makeItem({ id: "item_old_local", collectionId: "col_old_local" })],
        localDeletedCollections: [],
        localDeletedItems: [],
        backupCollections: [
          makeCollection({ id: "col_from_backup", name: "Restored" }),
        ],
        backupItems: [
          makeItem({ id: "item_from_backup", collectionId: "col_from_backup" }),
        ],
        systemCollection: SYS_COL,
        now: 12_000,
      });

      assert.equal(replaced.collections.some((c) => c.id === "inbox"), true);
      assert.equal(
        replaced.collections.some((c) => c.id === "col_from_backup"),
        true
      );
      assert.equal(
        replaced.collections.some((c) => c.id === "col_old_local"),
        false
      );
      assert.deepEqual(replaced.deletedCollectionIds, ["col_old_local"]);
      assert.deepEqual(replaced.deletedItemIds, ["item_old_local"]);
      assert.equal(replaced.deletedCollections[0].deletedAt, 12_000);
      assert.equal(replaced.deletedItems[0].deletedAt, 12_000);
    });
  });
});
