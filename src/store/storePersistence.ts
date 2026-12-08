import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StateStorage } from "zustand/middleware";
import type {
  AppSettings,
  Collection,
  PendingSyncMutation,
  SavedItem,
  SyncTombstone,
} from "../types/models";
import { sanitizeCollectionHierarchy } from "../utils/collectionHierarchy";
import {
  preserveFormattingDescription,
  stripSocialPlatformWrappers,
} from "../utils/metadataParser";
import { syncNotificationEnabledState } from "../utils/notificationManager";
import { getEntityUpdatedAt, pruneTombstones } from "../utils/syncMerge";

/**
 * SSR-safe AsyncStorage wrapper for Expo Web static rendering & React Native.
 */
export const ssrSafeStoreStorage: StateStorage = {
  getItem: async (name) => {
    if (Platform.OS === "web" && typeof window === "undefined") {
      return null;
    }
    return AsyncStorage.getItem(name);
  },
  setItem: async (name, value) => {
    if (Platform.OS === "web" && typeof window === "undefined") {
      return;
    }
    await AsyncStorage.setItem(name, value);
  },
  removeItem: async (name) => {
    if (Platform.OS === "web" && typeof window === "undefined") {
      return;
    }
    await AsyncStorage.removeItem(name);
  },
};

export interface PersistedSimpanInSlice {
  isOnboarded: boolean;
  cloudOwnerUserId: string | null;
  cloudProjectUrl: string | null;
  settings: AppSettings;
  collections: Collection[];
  items: SavedItem[];
  deletedCollections: SyncTombstone[];
  deletedItems: SyncTombstone[];
  pendingSyncQueue: PendingSyncMutation[];
}

/**
 * Sanitizes and self-heals rehydrated store state (tombstone pruning, hierarchy repair,
 * deduplicated item IDs, and social wrapper cleanup).
 */
export function rehydrateSimpanInStoreState(
  state: PersistedSimpanInSlice | undefined,
  systemCollection: Collection
): void {
  if (!state) return;

  syncNotificationEnabledState(Boolean(state.settings?.notificationsEnabled));
  state.cloudOwnerUserId =
    typeof state.cloudOwnerUserId === "string" && state.cloudOwnerUserId
      ? state.cloudOwnerUserId
      : null;
  state.cloudProjectUrl =
    typeof state.cloudProjectUrl === "string" && state.cloudProjectUrl
      ? state.cloudProjectUrl
      : null;
  state.deletedCollections = Array.isArray(state.deletedCollections)
    ? state.deletedCollections
    : [];
  state.deletedItems = Array.isArray(state.deletedItems)
    ? state.deletedItems
    : [];
  state.pendingSyncQueue = Array.isArray(state.pendingSyncQueue)
    ? state.pendingSyncQueue
    : [];

  if (!state.isOnboarded) {
    state.collections = [systemCollection];
    state.items = [];
    state.deletedCollections = [];
    state.deletedItems = [];
    state.pendingSyncQueue = [];
    state.cloudOwnerUserId = null;
    state.cloudProjectUrl = null;
    return;
  }

  const now = Date.now();
  const pendingColIds = new Set(
    state.pendingSyncQueue
      .filter((m) => m.entityType === "collection")
      .map((m) => m.entityId)
  );
  const pendingItemIds = new Set(
    state.pendingSyncQueue
      .filter((m) => m.entityType === "item")
      .map((m) => m.entityId)
  );

  state.deletedCollections = pruneTombstones(
    state.deletedCollections,
    pendingColIds,
    now
  );
  state.deletedItems = pruneTombstones(
    state.deletedItems,
    pendingItemIds,
    now
  );

  const delColMap = new Map(state.deletedCollections.map((t) => [t.id, t]));
  const delItemMap = new Map(state.deletedItems.map((t) => [t.id, t]));

  if (Array.isArray(state.collections)) {
    state.collections = sanitizeCollectionHierarchy(state.collections)
      .filter((c) => {
        if (c.id === systemCollection.id || c.isSystem) return true;
        const tomb = delColMap.get(c.id);
        return !tomb || getEntityUpdatedAt(c) > tomb.deletedAt;
      })
      .map((c) => {
        const updatedAt = getEntityUpdatedAt(c);
        const normalizedName =
          (c.id === systemCollection.id || c.isSystem) &&
          c.name === "Belum Diurutkan"
            ? systemCollection.name
            : c.name;
        return { ...c, name: normalizedName, updatedAt };
      });
  }

  if (Array.isArray(state.items)) {
    const seenIds = new Set<string>();
    state.items = state.items
      .filter((it) => {
        const tomb = delItemMap.get(it.id);
        return !tomb || getEntityUpdatedAt(it) > tomb.deletedAt;
      })
      .map((it, idx) => {
        let cleanId = it.id;
        if (seenIds.has(cleanId)) {
          cleanId = `${cleanId}_dup_${idx}`;
        }
        seenIds.add(cleanId);

        const desc = it.description
          ? preserveFormattingDescription(it.description)
          : it.description;

        let title = it.title;
        let author = it.author;
        if (title) {
          const stripped = stripSocialPlatformWrappers(title);
          if (stripped.cleaned && stripped.cleaned !== title) {
            title = stripped.cleaned;
            if (stripped.author && !author) {
              author = stripped.author;
            }
          }
        }

        return {
          ...it,
          id: cleanId,
          description: desc,
          title,
          author,
          updatedAt: getEntityUpdatedAt(it),
        };
      });
  }
}
