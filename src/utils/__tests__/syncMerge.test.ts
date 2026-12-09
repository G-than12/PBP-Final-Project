import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Collection, PendingSyncMutation, SavedItem, SyncTombstone } from "../../types/models";
import {
  AUTO_PULL_COOLDOWN_MS,
  AUTO_PULL_FAILURE_COOLDOWN_MS,
  BASE_RETRY_DELAY_MS,
  MAX_RETRY_DELAY_MS,
  computeRetryDelayMs,
  enqueueSyncMutation,
  enqueueSyncMutations,
  getEarliestNextRetryAt,
  getReadySyncMutations,
  markMutationFailed,
  markMutationSucceeded,
  mergeCollectionsWithTombstones,
  mergeItemsWithTombstones,
  parseAuthRecoveryUrl,
  parseSupabaseAuthRedirectUrl,
  parseTimestampMs,
  pruneTombstones,
  recordTombstone,
  recordTombstones,
  removeTombstones,
  resolveAuthWorkspaceAction,
  shouldAutoPullCloudSync,
} from "../syncMerge";

const SYS_COL: Collection = {
  id: "inbox",
  name: "Utama",
  color: "#8FC9FF",
  icon: "archive",
  isSystem: true,
  parentId: null,
  createdAt: 1000,
};

function makeCollection(overrides: Partial<Collection> & { id: string }): Collection {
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

describe("syncMerge", () => {
  describe("parseTimestampMs", () => {
    it("parses numbers, numeric strings, ISO strings, and rejects invalid values", () => {
      assert.equal(parseTimestampMs(1700000000000), 1700000000000);
      assert.equal(parseTimestampMs("1700000000000"), 1700000000000);
      assert.equal(
        parseTimestampMs("2026-12-04T05:00:00.000Z"),
        Date.parse("2026-12-04T05:00:00.000Z")
      );
      assert.equal(parseTimestampMs(null), null);
      assert.equal(parseTimestampMs("not-a-date"), null);
    });
  });

  describe("Offline sync queue coalescing and backoff", () => {
    it("coalesces upsert followed by delete into a single delete operation", () => {
      let queue: PendingSyncMutation[] = [];
      queue = enqueueSyncMutation(queue, {
        entityType: "item",
        entityId: "item_1",
        operation: "upsert",
        timestamp: 1000,
      });
      queue = enqueueSyncMutation(queue, {
        entityType: "item",
        entityId: "item_1",
        operation: "delete",
        timestamp: 2000,
      });

      assert.equal(queue.length, 1);
      assert.equal(queue[0].operation, "delete");
      assert.equal(queue[0].timestamp, 2000);
      assert.equal(queue[0].retryCount, 0);
    });

    it("ignores out-of-order older mutations for the same key", () => {
      let queue: PendingSyncMutation[] = enqueueSyncMutation([], {
        entityType: "item",
        entityId: "item_1",
        operation: "delete",
        timestamp: 2000,
      });
      queue = enqueueSyncMutation(queue, {
        entityType: "item",
        entityId: "item_1",
        operation: "upsert",
        timestamp: 1500,
      });

      assert.equal(queue.length, 1);
      assert.equal(queue[0].operation, "delete");
      assert.equal(queue[0].timestamp, 2000);
    });

    it("orders ready operations safely (collection upsert -> item upsert -> item delete -> collection delete)", () => {
      const queue = enqueueSyncMutations([], [
        { entityType: "collection", entityId: "c_del", operation: "delete", timestamp: 100 },
        { entityType: "item", entityId: "i_del", operation: "delete", timestamp: 200 },
        { entityType: "item", entityId: "i_up", operation: "upsert", timestamp: 300 },
        { entityType: "collection", entityId: "c_up", operation: "upsert", timestamp: 400 },
      ]);

      const ready = getReadySyncMutations(queue, 1000);
      assert.deepEqual(
        ready.map((m) => `${m.entityType}:${m.entityId}:${m.operation}`),
        [
          "collection:c_up:upsert",
          "item:i_up:upsert",
          "item:i_del:delete",
          "collection:c_del:delete",
        ]
      );
    });

    it("applies exponential backoff with cap and preserves newer in-flight edits", () => {
      assert.equal(computeRetryDelayMs(0), 0);
      assert.equal(computeRetryDelayMs(1), BASE_RETRY_DELAY_MS);
      assert.equal(computeRetryDelayMs(2), BASE_RETRY_DELAY_MS * 2);
      assert.equal(computeRetryDelayMs(20), MAX_RETRY_DELAY_MS);

      let queue = enqueueSyncMutation([], {
        entityType: "item",
        entityId: "item_1",
        operation: "upsert",
        timestamp: 1000,
      });

      queue = markMutationFailed(queue, "item:item_1", 1000, 1050, "Network error");
      assert.equal(queue[0].retryCount, 1);
      assert.equal(getEarliestNextRetryAt(queue), 1050 + BASE_RETRY_DELAY_MS);
      assert.equal(getReadySyncMutations(queue, 1050 + BASE_RETRY_DELAY_MS - 1).length, 0);
      assert.equal(getReadySyncMutations(queue, 1050 + BASE_RETRY_DELAY_MS).length, 1);

      // Simulate user editing item_1 again while older sync was in flight
      queue = enqueueSyncMutation(queue, {
        entityType: "item",
        entityId: "item_1",
        operation: "upsert",
        timestamp: 9000,
      });
      // Completing older attempt timestamp=1000 must NOT remove timestamp=9000
      queue = markMutationSucceeded(queue, "item:item_1", 1000);
      assert.equal(queue.length, 1);
      assert.equal(queue[0].timestamp, 9000);

      // Completing timestamp=9000 clears it
      queue = markMutationSucceeded(queue, "item:item_1", 9000);
      assert.equal(queue.length, 0);
    });

    it("coalesces large batch queue mutations and tombstones in O(N) via Map", () => {
      const inputs = Array.from({ length: 4000 }, (_, i) => ({
        entityType: "item" as const,
        entityId: `item_${i % 1000}`,
        operation: (i >= 3000 ? "delete" : "upsert") as "upsert" | "delete",
        timestamp: 10_000 + i,
      }));

      const queue = enqueueSyncMutations([], inputs);
      assert.equal(queue.length, 1000);
      assert.equal(queue[0].operation, "delete");
      assert.equal(queue[0].timestamp, 13_000);

      const tombBatch = recordTombstones(
        [{ id: "item_0", deletedAt: 50_000, updatedAt: 50_000 }],
        Array.from({ length: 2000 }, (_, i) => ({
          id: `item_${i % 1000}`,
          timestamp: 20_000 + i,
        }))
      );
      assert.equal(tombBatch.length, 1000);
      const tomb0 = tombBatch.find((t) => t.id === "item_0");
      assert.equal(tomb0?.deletedAt, 50_000);

      const prunedBatch = removeTombstones(
        tombBatch,
        Array.from({ length: 500 }, (_, i) => `item_${i}`)
      );
      assert.equal(prunedBatch.length, 500);
      assert.equal(
        prunedBatch.some((t) => t.id === "item_0"),
        false
      );
      assert.equal(
        prunedBatch.some((t) => t.id === "item_500"),
        true
      );
    });
  });

  describe("Tombstone & updatedAt merge", () => {
    it("prevents deleted item from resurrecting when remote still has older live copy", () => {
      const localTombstones: SyncTombstone[] = recordTombstone([], "item_1", 5000);
      const result = mergeItemsWithTombstones({
        localItems: [],
        localTombstones,
        remoteRecords: [
          {
            item: makeItem({ id: "item_1", createdAt: 1000, updatedAt: 3000 }),
            updatedAt: 3000,
            deletedAt: null,
          },
        ],
        validCollectionIds: new Set(["inbox"]),
        fallbackCollectionId: "inbox",
        now: 6000,
      });

      assert.equal(result.items.length, 0);
      assert.equal(result.tombstones.length, 1);
      assert.equal(result.tombstones[0].deletedAt, 5000);
      // Must push soft-delete tombstone up to Supabase
      assert.equal(result.itemsToPush.length, 1);
      assert.equal(result.itemsToPush[0].deletedAt, 5000);
    });

    it("removes local live item when remote tombstone is newer or equal", () => {
      const result = mergeItemsWithTombstones({
        localItems: [
          makeItem({ id: "item_1", title: "Local Stale", createdAt: 1000, updatedAt: 2000 }),
        ],
        localTombstones: [],
        remoteRecords: [
          {
            item: makeItem({ id: "item_1", title: "Remote Deleted", createdAt: 1000, updatedAt: 2000 }),
            updatedAt: 2000,
            deletedAt: 2000,
          },
        ],
        validCollectionIds: new Set(["inbox"]),
        fallbackCollectionId: "inbox",
        now: 4000,
      });

      assert.equal(result.items.length, 0);
      assert.equal(result.tombstones.length, 1);
      assert.equal(result.tombstones[0].deletedAt, 2000);
    });

    it("resolves live item edits using updatedAt LWW", () => {
      const result = mergeItemsWithTombstones({
        localItems: [
          makeItem({ id: "a", title: "Local Newer", createdAt: 1000, updatedAt: 5000 }),
          makeItem({ id: "b", title: "Local Older", createdAt: 1000, updatedAt: 2000 }),
        ],
        localTombstones: [],
        remoteRecords: [
          {
            item: makeItem({ id: "a", title: "Remote Older", createdAt: 1000, updatedAt: 3000 }),
            updatedAt: 3000,
            deletedAt: null,
          },
          {
            item: makeItem({ id: "b", title: "Remote Newer", createdAt: 1000, updatedAt: 7000 }),
            updatedAt: 7000,
            deletedAt: null,
          },
        ],
        validCollectionIds: new Set(["inbox"]),
        fallbackCollectionId: "inbox",
        now: 8000,
      });

      const byId = new Map(result.items.map((it) => [it.id, it]));
      assert.equal(byId.get("a")?.title, "Local Newer");
      assert.equal(byId.get("b")?.title, "Remote Newer");
      assert.deepEqual(
        result.itemsToPush.map((p) => p.item.id),
        ["a"]
      );
    });

    it("prevents deleted collection resurrection and remaps orphaned items to inbox", () => {
      const colMerge = mergeCollectionsWithTombstones({
        localCollections: [SYS_COL],
        localTombstones: recordTombstone([], "col_old", 6000),
        remoteRecords: [
          {
            collection: makeCollection({ id: "col_old", name: "Old", createdAt: 1000, updatedAt: 2000 }),
            updatedAt: 2000,
            deletedAt: null,
          },
        ],
        systemCollection: SYS_COL,
        now: 7000,
      });

      assert.equal(colMerge.collections.map((c) => c.id).includes("col_old"), false);
      assert.equal(
        colMerge.collectionsToPush.some((p) => p.collection.id === "col_old" && p.deletedAt === 6000),
        true
      );

      const validColIds = new Set(colMerge.collections.map((c) => c.id));
      const itemMerge = mergeItemsWithTombstones({
        localItems: [],
        localTombstones: [],
        remoteRecords: [
          {
            item: makeItem({ id: "orphan_1", collectionId: "col_old", createdAt: 1000, updatedAt: 3000 }),
            updatedAt: 3000,
            deletedAt: null,
          },
        ],
        validCollectionIds: validColIds,
        fallbackCollectionId: "inbox",
        now: 7000,
      });

      assert.equal(itemMerge.items[0].collectionId, "inbox");
      assert.equal(itemMerge.itemsToPush[0].item.collectionId, "inbox");
    });

    it("prunes expired tombstones while preserving protected pending delete IDs", () => {
      const tombstones: SyncTombstone[] = [
        { id: "old_synced", deletedAt: 1000, updatedAt: 1000 },
        { id: "old_pending", deletedAt: 1000, updatedAt: 1000 },
        { id: "recent", deletedAt: 99_000, updatedAt: 99_000 },
      ];
      const pruned = pruneTombstones(
        tombstones,
        new Set(["old_pending"]),
        100_000,
        50_000
      );

      assert.deepEqual(
        pruned.map((t) => t.id),
        ["old_pending", "recent"]
      );
    });
  });

  describe("shouldAutoPullCloudSync", () => {
    it("blocks auto-pull when disabled, unconfigured, or app is not active", () => {
      assert.equal(
        shouldAutoPullCloudSync({
          isConfigured: false,
          isOnboarded: true,
          cloudSyncEnabled: true,
          isAppActive: true,
          now: 500_000,
        }),
        false
      );
      assert.equal(
        shouldAutoPullCloudSync({
          isConfigured: true,
          isOnboarded: true,
          cloudSyncEnabled: true,
          isAppActive: false,
          now: 500_000,
        }),
        false
      );
    });

    it("enforces sync cooldown and failure cooldown unless forced", () => {
      const now = 1_000_000;
      assert.equal(
        shouldAutoPullCloudSync({
          isConfigured: true,
          isOnboarded: true,
          cloudSyncEnabled: true,
          isAppActive: true,
          now,
          lastCloudSyncAt: null,
          lastAutoPullAttemptAt: null,
        }),
        true
      );

      assert.equal(
        shouldAutoPullCloudSync({
          isConfigured: true,
          isOnboarded: true,
          cloudSyncEnabled: true,
          isAppActive: true,
          now,
          lastCloudSyncAt: now - (AUTO_PULL_COOLDOWN_MS - 1000),
          lastAutoPullAttemptAt: null,
        }),
        false
      );

      assert.equal(
        shouldAutoPullCloudSync({
          isConfigured: true,
          isOnboarded: true,
          cloudSyncEnabled: true,
          isAppActive: true,
          now,
          lastCloudSyncAt: now - AUTO_PULL_COOLDOWN_MS - 1000,
          lastAutoPullAttemptAt: now - (AUTO_PULL_FAILURE_COOLDOWN_MS - 1000),
        }),
        false
      );

      assert.equal(
        shouldAutoPullCloudSync({
          isConfigured: true,
          isOnboarded: true,
          cloudSyncEnabled: true,
          isAppActive: true,
          now,
          lastCloudSyncAt: now - 1000,
          force: true,
        }),
        true
      );
    });
  });

  describe("resolveAuthWorkspaceAction", () => {
    it("preserves guest workspace when unauthenticated and no cloud history exists", () => {
      assert.deepEqual(
        resolveAuthWorkspaceAction({
          activeUserId: null,
          currentProjectUrl: "https://proj.supabase.co",
          storedOwnerUserId: null,
          storedProjectUrl: null,
          cloudSyncEnabled: false,
          lastCloudSyncAt: null,
        }),
        { type: "none" }
      );
    });

    it("clears cloud workspace when unauthenticated but stored data belonged to an account", () => {
      assert.deepEqual(
        resolveAuthWorkspaceAction({
          activeUserId: null,
          currentProjectUrl: "https://proj.supabase.co",
          storedOwnerUserId: "user_a",
          storedProjectUrl: "https://proj.supabase.co",
          cloudSyncEnabled: true,
          lastCloudSyncAt: 1700000000000,
        }),
        { type: "clear_cloud_workspace" }
      );

      // Legacy synced store before storedOwnerUserId existed
      assert.deepEqual(
        resolveAuthWorkspaceAction({
          activeUserId: null,
          currentProjectUrl: "https://proj.supabase.co",
          storedOwnerUserId: null,
          storedProjectUrl: null,
          cloudSyncEnabled: false,
          lastCloudSyncAt: 1700000000000,
        }),
        { type: "clear_cloud_workspace" }
      );
    });

    it("switches and clears workspace when a different account or project signs in", () => {
      assert.deepEqual(
        resolveAuthWorkspaceAction({
          activeUserId: "user_b",
          currentProjectUrl: "https://proj.supabase.co",
          storedOwnerUserId: "user_a",
          storedProjectUrl: "https://proj.supabase.co",
          cloudSyncEnabled: true,
          lastCloudSyncAt: 1700000000000,
        }),
        {
          type: "switch_owner_and_clear",
          userId: "user_b",
          projectUrl: "https://proj.supabase.co",
        }
      );

      assert.deepEqual(
        resolveAuthWorkspaceAction({
          activeUserId: "user_a",
          currentProjectUrl: "https://newproj.supabase.co",
          storedOwnerUserId: "user_a",
          storedProjectUrl: "https://oldproj.supabase.co",
          cloudSyncEnabled: true,
          lastCloudSyncAt: 1700000000000,
        }),
        {
          type: "switch_owner_and_clear",
          userId: "user_a",
          projectUrl: "https://newproj.supabase.co",
        }
      );
    });

    it("binds ownership without clearing when transitioning from guest to first login", () => {
      assert.deepEqual(
        resolveAuthWorkspaceAction({
          activeUserId: "user_a",
          currentProjectUrl: "https://proj.supabase.co",
          storedOwnerUserId: null,
          storedProjectUrl: null,
          cloudSyncEnabled: false,
          lastCloudSyncAt: null,
        }),
        {
          type: "bind_owner",
          userId: "user_a",
          projectUrl: "https://proj.supabase.co",
        }
      );
    });
  });

  describe("parseAuthRecoveryUrl", () => {
    it("extracts hash recovery tokens and query recovery params", () => {
      assert.deepEqual(
        parseAuthRecoveryUrl(
          "http://localhost:8081/#access_token=abc&refresh_token=def&type=recovery"
        ),
        {
          isRecovery: true,
          accessToken: "abc",
          refreshToken: "def",
          code: undefined,
          tokenHash: undefined,
          type: "recovery",
          error: undefined,
          errorDescription: undefined,
        }
      );

      assert.deepEqual(
        parseAuthRecoveryUrl(
          "simpanin://auth?token_hash=th_123&type=recovery"
        ),
        {
          isRecovery: true,
          accessToken: undefined,
          refreshToken: undefined,
          code: undefined,
          tokenHash: "th_123",
          type: "recovery",
          error: undefined,
          errorDescription: undefined,
        }
      );

      assert.deepEqual(
        parseAuthRecoveryUrl("http://localhost:8081/home"),
        {
          isRecovery: false,
          accessToken: undefined,
          refreshToken: undefined,
          code: undefined,
          tokenHash: undefined,
          type: undefined,
          error: undefined,
          errorDescription: undefined,
        }
      );

      assert.deepEqual(
        parseSupabaseAuthRedirectUrl(
          "http://localhost:8081/auth?error=access_denied&error_description=User+cancelled"
        ),
        {
          isRecovery: false,
          accessToken: undefined,
          refreshToken: undefined,
          code: undefined,
          tokenHash: undefined,
          type: undefined,
          error: "access_denied",
          errorDescription: "User cancelled",
        }
      );

      assert.equal(
        parseAuthRecoveryUrl("http://localhost:8081/auth?recovery=1").isRecovery,
        false
      );
      assert.equal(
        parseAuthRecoveryUrl("http://localhost:8081/auth?type=recovery").isRecovery,
        false
      );
    });
  });
});
