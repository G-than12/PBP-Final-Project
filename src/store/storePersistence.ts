import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StateStorage } from "zustand/middleware";
import type {
  AppSettings,
  Collection,
  PendingSyncMutation,
  SavedItem,
  SortOption,
  SyncTombstone,
} from "../types/models";
import { sanitizeCollectionHierarchy } from "../utils/collectionHierarchy";
import {
  preserveFormattingDescription,
  stripSocialPlatformWrappers,
} from "../utils/metadataParser";
import { getEntityUpdatedAt, pruneTombstones } from "../utils/syncMerge";
import type { SimpanInStoreState } from "./slices/types";

export const STORE_PERSIST_VERSION = 1;

const VALID_SORT_OPTIONS = new Set<SortOption>([
  "newest",
  "oldest",
  "title",
  "unreviewed",
]);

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
  sortOption: SortOption;
}

/**
 * Selects only persistent domain data for storage serialization (excluding action methods
 * and any future transient UI flags).
 */
export function partializeSimpanInStoreState(
  state: SimpanInStoreState
): PersistedSimpanInSlice {
  return {
    isOnboarded: state.isOnboarded,
    cloudOwnerUserId: state.cloudOwnerUserId,
    cloudProjectUrl: state.cloudProjectUrl,
    settings: state.settings,
    collections: state.collections,
    items: state.items,
    deletedCollections: state.deletedCollections,
    deletedItems: state.deletedItems,
    pendingSyncQueue: state.pendingSyncQueue,
    sortOption: state.sortOption,
  };
}

function normalizeSortOption(raw: unknown): SortOption {
  return typeof raw === "string" && VALID_SORT_OPTIONS.has(raw as SortOption)
    ? (raw as SortOption)
    : "title";
}

function normalizeSettings(
  raw: unknown,
  defaultSettings: AppSettings
): AppSettings {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Partial<AppSettings>)
      : {};

  const homeTitle: [string, string] =
    Array.isArray(obj.homeTitle) &&
    obj.homeTitle.length === 2 &&
    typeof obj.homeTitle[0] === "string" &&
    typeof obj.homeTitle[1] === "string"
      ? [obj.homeTitle[0], obj.homeTitle[1]]
      : defaultSettings.homeTitle;

  return {
    darkMode:
      typeof obj.darkMode === "boolean"
        ? obj.darkMode
        : defaultSettings.darkMode,
    homeTitle,
    cloudSyncEnabled:
      typeof obj.cloudSyncEnabled === "boolean"
        ? obj.cloudSyncEnabled
        : defaultSettings.cloudSyncEnabled,
    autoExtractMetadata:
      typeof obj.autoExtractMetadata === "boolean"
        ? obj.autoExtractMetadata
        : defaultSettings.autoExtractMetadata,
    notificationsEnabled:
      typeof obj.notificationsEnabled === "boolean"
        ? obj.notificationsEnabled
        : defaultSettings.notificationsEnabled,
    lastBackupDate:
      typeof obj.lastBackupDate === "string" ? obj.lastBackupDate : undefined,
    lastCloudSyncAt:
      typeof obj.lastCloudSyncAt === "number" &&
      Number.isFinite(obj.lastCloudSyncAt)
        ? obj.lastCloudSyncAt
        : null,
    settingsUpdatedAt:
      typeof obj.settingsUpdatedAt === "number" &&
      Number.isFinite(obj.settingsUpdatedAt)
        ? obj.settingsUpdatedAt
        : null,
  };
}

/**
 * Migrates persisted store snapshots from legacy unversioned storage (v0) or older schema versions
 * to `STORE_PERSIST_VERSION`, validating field types and repairing missing defaults.
 */
export function migrateSimpanInStoreState(
  persistedState: unknown,
  _version: number,
  systemCollection: Collection,
  defaultSettings: AppSettings
): PersistedSimpanInSlice {
  const raw =
    persistedState &&
    typeof persistedState === "object" &&
    !Array.isArray(persistedState)
      ? (persistedState as Record<string, unknown>)
      : {};

  const migrated: PersistedSimpanInSlice = {
    isOnboarded: Boolean(raw.isOnboarded),
    cloudOwnerUserId:
      typeof raw.cloudOwnerUserId === "string" && raw.cloudOwnerUserId
        ? raw.cloudOwnerUserId
        : null,
    cloudProjectUrl:
      typeof raw.cloudProjectUrl === "string" && raw.cloudProjectUrl
        ? raw.cloudProjectUrl
        : null,
    settings: normalizeSettings(raw.settings, defaultSettings),
    collections: Array.isArray(raw.collections)
      ? (raw.collections as Collection[])
      : [systemCollection],
    items: Array.isArray(raw.items) ? (raw.items as SavedItem[]) : [],
    deletedCollections: Array.isArray(raw.deletedCollections)
      ? (raw.deletedCollections as SyncTombstone[])
      : [],
    deletedItems: Array.isArray(raw.deletedItems)
      ? (raw.deletedItems as SyncTombstone[])
      : [],
    pendingSyncQueue: Array.isArray(raw.pendingSyncQueue)
      ? (raw.pendingSyncQueue as PendingSyncMutation[])
      : [],
    sortOption: normalizeSortOption(raw.sortOption),
  };

  rehydrateSimpanInStoreState(migrated, systemCollection);
  return migrated;
}

/**
 * Sanitizes and self-heals rehydrated store state purely (tombstone pruning, hierarchy repair,
 * deduplicated IDs, and social wrapper cleanup) without triggering IO/notification side effects.
 */
export function rehydrateSimpanInStoreState(
  state: PersistedSimpanInSlice | undefined,
  systemCollection: Collection
): void {
  if (!state) return;

  state.sortOption = normalizeSortOption(state.sortOption);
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

  const rawCols = Array.isArray(state.collections)
    ? state.collections
    : [systemCollection];
  const dedupedColMap = new Map<string, Collection>();
  for (const col of rawCols) {
    if (!col || !col.id) continue;
    const prev = dedupedColMap.get(col.id);
    if (!prev || getEntityUpdatedAt(col) > getEntityUpdatedAt(prev)) {
      dedupedColMap.set(col.id, col);
    }
  }
  const uniqueCols = Array.from(dedupedColMap.values());
  const cleanedCols: Collection[] = sanitizeCollectionHierarchy(uniqueCols)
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

  if (
    !cleanedCols.some(
      (c) => c.id === systemCollection.id || Boolean(c.isSystem)
    )
  ) {
    cleanedCols.unshift(systemCollection);
  }
  state.collections = cleanedCols;

  if (Array.isArray(state.items)) {
    const seenIds = new Set<string>();
    state.items = state.items
      .filter((it) => {
        if (!it || !it.id) return false;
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
          tags: Array.isArray(it.tags) ? it.tags : [],
          notes: typeof it.notes === "string" ? it.notes : "",
          description: desc,
          title,
          author,
          updatedAt: getEntityUpdatedAt(it),
        };
      });
  } else {
    state.items = [];
  }
}
