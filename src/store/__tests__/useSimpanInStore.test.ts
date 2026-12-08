import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

const NodeModule = require("node:module") as ModuleLoader;
const originalLoad = NodeModule._load;
const memoryStorage = new Map<string, string>();
const canceledNotifications: string[] = [];

type UseSimpanInStoreModule = typeof import("../useSimpanInStore");
let storeModule: UseSimpanInStoreModule;

before(() => {
  NodeModule._load = function patchedLoad(
    request: string,
    parent: NodeModule | null,
    isMain: boolean
  ) {
    if (request === "react-native") {
      return {
        Platform: { OS: "ios", select: (opts: Record<string, unknown>) => opts.ios ?? opts.default },
      };
    }
    if (request === "@react-native-async-storage/async-storage") {
      return {
        __esModule: true,
        default: {
          getItem: async (k: string) => memoryStorage.get(k) ?? null,
          setItem: async (k: string, v: string) => {
            memoryStorage.set(k, v);
          },
          removeItem: async (k: string) => {
            memoryStorage.delete(k);
          },
        },
      };
    }
    if (request === "expo-notifications") {
      return {
        AndroidImportance: { HIGH: 4 },
        setNotificationHandler: () => {},
        setNotificationChannelAsync: async () => {},
        getPermissionsAsync: async () => ({ status: "granted" }),
        requestPermissionsAsync: async () => ({ status: "granted" }),
        scheduleNotificationAsync: async () => "notif_mock_1",
        cancelScheduledNotificationAsync: async (id: string) => {
          canceledNotifications.push(id);
        },
        getAllScheduledNotificationsAsync: async () => [],
      };
    }
    if (request === "expo-file-system/legacy") {
      return {
        documentDirectory: "/tmp/simpanin-test/",
        getInfoAsync: async () => ({ exists: false }),
        makeDirectoryAsync: async () => {},
        deleteAsync: async () => {},
        downloadAsync: async () => ({ status: 404 }),
        copyAsync: async () => {},
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  storeModule = require("../useSimpanInStore") as UseSimpanInStoreModule;
});

after(() => {
  NodeModule._load = originalLoad;
});

beforeEach(() => {
  memoryStorage.clear();
  canceledNotifications.length = 0;
  const state = storeModule.useSimpanInStore.getState();
  state.setCloudSync(false);
  state.setOnboarded(true);
  state.resetToCleanDatabase();
  storeModule.useSimpanInStore.setState({
    deletedCollections: [],
    deletedItems: [],
    pendingSyncQueue: [],
    cloudOwnerUserId: null,
    cloudProjectUrl: null,
  });
});

describe("useSimpanInStore", () => {
  it("creates, updates, reparents, and deletes collections while guarding 1-level hierarchy", () => {
    const store = storeModule.useSimpanInStore;
    const parent = store.getState().addCollection({
      name: "Pekerjaan",
      color: "#F7CB54",
      icon: "folder",
    });
    const sub = store.getState().addCollection({
      name: "Desain",
      color: "#8FC9FF",
      icon: "book",
      parentId: parent.id,
    });
    const third = store.getState().addCollection({
      name: "Referensi",
      color: "#A6E3D1",
      icon: "globe",
    });

    // Attempting to nest `third` under `sub` (which already has a parent) is sanitized to root
    store.getState().updateCollection(third.id, { parentId: sub.id });
    const afterNestedAttempt = store
      .getState()
      .collections.find((c) => c.id === third.id);
    assert.equal(afterNestedAttempt?.parentId, null);

    // Add item inside subcollection, then delete subcollection -> item moves to Utama & tombstone created
    const link = store.getState().addLink({
      url: "https://figma.com/file/demo",
      title: "Mockup UI",
      collectionId: sub.id,
    });

    store.getState().deleteCollection(sub.id);

    const stateAfterDelete = store.getState();
    assert.equal(
      stateAfterDelete.collections.some((c) => c.id === sub.id),
      false
    );
    assert.equal(
      stateAfterDelete.items.find((it) => it.id === link.id)?.collectionId,
      storeModule.SYSTEM_COLLECTION.id
    );
    assert.equal(
      stateAfterDelete.deletedCollections.some((t) => t.id === sub.id),
      true
    );

    // Undo restores the deleted collection and moves items back
    store.getState().restoreDeletedCollection({
      collection: sub,
      reparentedChildIds: [],
      movedItemIds: [link.id],
    });
    const stateAfterUndo = store.getState();
    assert.equal(
      stateAfterUndo.collections.some((c) => c.id === sub.id),
      true
    );
    assert.equal(
      stateAfterUndo.items.find((it) => it.id === link.id)?.collectionId,
      sub.id
    );
    assert.equal(
      stateAfterUndo.deletedCollections.some((t) => t.id === sub.id),
      false
    );
  });

  it("never deletes the system Utama collection", () => {
    const store = storeModule.useSimpanInStore;
    store.getState().deleteCollection(storeModule.SYSTEM_COLLECTION.id);
    assert.equal(
      store
        .getState()
        .collections.some((c) => c.id === storeModule.SYSTEM_COLLECTION.id),
      true
    );
  });

  it("handles link CRUD, duplicate prevention, batch actions, and undo restore", () => {
    const store = storeModule.useSimpanInStore;
    const folderA = store.getState().addCollection({
      name: "Artikel",
      color: "#8FC9FF",
      icon: "book",
    });
    const folderB = store.getState().addCollection({
      name: "Arsip",
      color: "#A6E3D1",
      icon: "archive",
    });

    const first = store.getState().addLink({
      url: "https://reactnative.dev/docs/flatlist?utm_source=demo",
      title: "FlatList Docs",
      collectionId: folderA.id,
      tags: ["RN", "  Performance  "],
    });

    // allowDuplicate: false returns existing normalized duplicate
    const dupAttempt = store.getState().addLink({
      url: "https://reactnative.dev/docs/flatlist",
      title: "Duplicate Attempt",
      collectionId: folderA.id,
      allowDuplicate: false,
    });
    assert.equal(dupAttempt.id, first.id);
    assert.equal(store.getState().items.length, 1);
    assert.deepEqual(first.tags, ["rn", "performance"]);

    const second = store.getState().addLink({
      url: "https://expo.dev",
      title: "Expo Platform",
      collectionId: folderA.id,
    });

    store.getState().togglePin(first.id);
    store.getState().addTagToLinks([first.id, second.id], "#Mobile");
    store.getState().moveLinks([first.id, second.id], folderB.id);
    store.getState().markLinksReviewed([first.id, second.id]);

    const updated = store.getState().items;
    assert.equal(updated.find((i) => i.id === first.id)?.isPinned, true);
    assert.equal(
      updated.every((i) => i.collectionId === folderB.id && i.isReviewed),
      true
    );
    assert.equal(
      updated.every((i) => i.tags.includes("mobile")),
      true
    );

    // Delete & cancel notification + undo restoration
    const snapshot = store.getState().items.find((i) => i.id === first.id)!;
    store.getState().updateLink(first.id, {
      reminderNotificationId: "notif_to_cancel",
    });
    store.getState().deleteLinks([first.id]);
    assert.equal(canceledNotifications.includes("notif_to_cancel"), true);
    assert.equal(store.getState().items.length, 1);

    store.getState().restoreDeletedLinks([snapshot]);
    assert.equal(store.getState().items.length, 2);
    assert.equal(
      store.getState().deletedItems.some((t) => t.id === first.id),
      false
    );
  });

  it("enqueues sync mutations when cloudSyncEnabled is true and isolates accounts cleanly", () => {
    const store = storeModule.useSimpanInStore;
    store.getState().setCloudSync(true);

    const col = store.getState().addCollection({
      name: "Cloud Folder",
      color: "#F7CB54",
      icon: "folder",
    });
    const item = store.getState().addLink({
      url: "https://supabase.com/docs",
      title: "Supabase Docs",
      collectionId: col.id,
    });

    const queue = store.getState().pendingSyncQueue;
    assert.equal(
      queue.some((q) => q.entityType === "collection" && q.entityId === col.id),
      true
    );
    assert.equal(
      queue.some((q) => q.entityType === "item" && q.entityId === item.id),
      true
    );

    // First login binds guest data to user_1 without wiping local entities
    store
      .getState()
      .prepareWorkspaceForAuthenticatedUser("user_1", "https://a.supabase.co");
    assert.equal(store.getState().cloudOwnerUserId, "user_1");
    assert.equal(store.getState().items.length, 1);

    // Switching to user_2 clears user_1's local workspace cleanly
    store
      .getState()
      .prepareWorkspaceForAuthenticatedUser("user_2", "https://a.supabase.co");
    assert.equal(store.getState().cloudOwnerUserId, "user_2");
    assert.equal(store.getState().items.length, 0);
    assert.equal(store.getState().collections.length, 1);
  });

  it("loads sample demo data and supports merge vs replace backup imports", () => {
    const store = storeModule.useSimpanInStore;
    store.getState().loadSampleDemoData();

    assert.ok(store.getState().collections.length >= 4);
    assert.ok(store.getState().items.length >= 6);

    const customOnly = store.getState().addLink({
      url: "https://simpanin.app/custom",
      title: "Custom Bookmark",
      collectionId: storeModule.SYSTEM_COLLECTION.id,
    });

    const mergeRes = store.getState().importDatabase({
      mode: "merge",
      collections: [
        {
          id: "col_backup",
          name: "Cadangan",
          color: "#D0B7FF",
          icon: "book",
          parentId: null,
          createdAt: Date.now(),
        },
      ],
      items: [
        {
          id: "item_backup",
          url: "https://backup.example",
          title: "Dari Backup",
          description: "",
          source: "Web",
          collectionId: "col_backup",
          isPinned: false,
          isReviewed: true,
          tags: [],
          notes: "",
          createdAt: Date.now(),
        },
      ],
    });

    assert.equal(mergeRes.addedCollectionCount, 1);
    assert.equal(mergeRes.addedItemCount, 1);
    assert.equal(
      store.getState().items.some((i) => i.id === customOnly.id),
      true
    );

    const replaceRes = store.getState().importDatabase({
      mode: "replace",
      collections: [],
      items: [
        {
          id: "only_item",
          url: "https://only.example",
          title: "Satu-Satunya",
          description: "",
          source: "Web",
          collectionId: storeModule.SYSTEM_COLLECTION.id,
          isPinned: false,
          isReviewed: false,
          tags: [],
          notes: "",
          createdAt: Date.now(),
        },
      ],
    });

    assert.equal(replaceRes.totalItems, 1);
    assert.equal(store.getState().items[0]?.id, "only_item");
  });
});
