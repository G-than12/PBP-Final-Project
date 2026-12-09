import type { StateCreator } from "zustand";
import type {
  AppSettings,
  Collection,
  PendingSyncMutation,
  SavedItem,
  SortOption,
  SyncTombstone,
} from "../../types/models";
import type { BackupImportMode } from "../../utils/backupMerge";
import { cancelDeadlineNotification } from "../../utils/notificationManager";

export interface ImportDatabaseResult {
  mode: BackupImportMode;
  addedCollectionCount: number;
  updatedCollectionCount: number;
  skippedOlderCollectionCount: number;
  addedItemCount: number;
  updatedItemCount: number;
  skippedOlderItemCount: number;
  totalCollections: number;
  totalItems: number;
}

export const SYSTEM_COLLECTION: Collection = {
  id: "inbox",
  name: "Utama",
  color: "#8FC9FF",
  icon: "archive",
  isSystem: true,
  parentId: null,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  deletedAt: null,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  darkMode: false,
  homeTitle: ["Simpan sekarang.", "Temukan kapan saja."],
  cloudSyncEnabled: false,
  autoExtractMetadata: true,
  notificationsEnabled: false,
  lastCloudSyncAt: null,
};

export interface AddCollectionInput {
  name: string;
  color: string;
  icon: string;
  parentId?: string | null;
}

export interface RestoreDeletedCollectionInput {
  collection: Collection;
  reparentedChildIds: string[];
  movedItemIds: string[];
}

export interface AddLinkInput {
  url: string;
  title: string;
  description?: string;
  source?: string;
  collectionId?: string;
  isPinned?: boolean;
  tags?: string[];
  notes?: string;
  image?: string;
  author?: string;
  deadline?: number | null;
  reminderTiming?: "h3" | "h1" | "h0" | "custom" | null;
  reminderNotificationId?: string | null;
  customReminderTime?: number | null;
  allowDuplicate?: boolean;
}

export interface ImportDatabaseInput {
  collections?: Collection[];
  items?: SavedItem[];
  settings?: Partial<AppSettings>;
  mode?: BackupImportMode;
}

export interface ApplyCloudSyncResultPayload {
  collections: Collection[];
  items: SavedItem[];
  deletedCollections: SyncTombstone[];
  deletedItems: SyncTombstone[];
  remoteSettings?: Partial<AppSettings> | null;
  expectedUserId?: string | null;
  syncStartedAt: number;
  syncedAt: number;
}

export type QueueMutationResultInput =
  | { status: "success"; syncedTimestamp: number }
  | {
      status: "failed";
      attemptTimestamp: number;
      failedAt: number;
      errorMessage: string;
    };

export interface SettingsSlice {
  isOnboarded: boolean;
  settings: AppSettings;
  sortOption: SortOption;
  setOnboarded: (val: boolean) => void;
  setDarkMode: (enabled: boolean) => void;
  setHomeTitle: (title: [string, string]) => void;
  setCloudSync: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setLastBackupDate: (isoDate: string) => void;
  setSortOption: (option: SortOption) => void;
}

export interface CollectionsSlice {
  collections: Collection[];
  deletedCollections: SyncTombstone[];
  addCollection: (col: AddCollectionInput) => Collection;
  updateCollection: (id: string, updates: Partial<Collection>) => void;
  deleteCollection: (id: string) => void;
  restoreDeletedCollection: (snapshot: RestoreDeletedCollectionInput) => void;
}

export interface ItemsSlice {
  items: SavedItem[];
  deletedItems: SyncTombstone[];
  findDuplicateLink: (url: string) => SavedItem | null;
  addLink: (item: AddLinkInput) => SavedItem;
  updateLink: (id: string, updates: Partial<SavedItem>) => void;
  deleteLink: (id: string) => void;
  restoreDeletedLink: (snapshot: SavedItem) => void;
  togglePin: (id: string) => void;
  toggleReviewed: (id: string) => void;
  moveLink: (id: string, targetCollectionId: string) => void;
  moveLinks: (ids: string[], targetCollectionId: string) => void;
  addTag: (id: string, tag: string) => void;
  removeTag: (id: string, tag: string) => void;
  addTagToLinks: (ids: string[], tag: string) => void;
  removeTagFromLinks: (ids: string[], tag: string) => void;
  markLinksReviewed: (ids: string[]) => void;
  deleteLinks: (ids: string[]) => void;
  restoreDeletedLinks: (snapshots: SavedItem[]) => void;
}

export interface SyncWorkspaceSlice {
  cloudOwnerUserId: string | null;
  cloudProjectUrl: string | null;
  pendingSyncQueue: PendingSyncMutation[];
  resetToCleanDatabase: () => void;
  loadSampleDemoData: () => void;
  importDatabase: (data: ImportDatabaseInput) => ImportDatabaseResult;
  prepareWorkspaceForAuthenticatedUser: (
    userId: string,
    projectUrl: string | null
  ) => void;
  clearLocalWorkspaceForSignOut: () => void;
  recordQueueMutationResult: (
    key: string,
    result: QueueMutationResultInput
  ) => void;
  clearPendingSyncQueue: () => void;
  setLocalReminderNotificationIds: (
    updates: ReadonlyArray<{ id: string; reminderNotificationId: string | null }>
  ) => void;
  clearAllLocalReminderIds: () => void;
  applyCloudSyncResult: (payload: ApplyCloudSyncResultPayload) => void;
}

export type SimpanInStoreState = SettingsSlice &
  CollectionsSlice &
  ItemsSlice &
  SyncWorkspaceSlice;

export type SimpanInSliceCreator<T> = StateCreator<
  SimpanInStoreState,
  [],
  [],
  T
>;

let idSequenceCounter = 0;

export function generateId(prefix = "id"): string {
  idSequenceCounter = (idSequenceCounter + 1) % 100_000;
  return `${prefix}_${Date.now()}_${idSequenceCounter.toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
}

export function buildEmptyWorkspaceSlice() {
  return {
    collections: [SYSTEM_COLLECTION],
    items: [] as SavedItem[],
    deletedCollections: [] as SyncTombstone[],
    deletedItems: [] as SyncTombstone[],
    pendingSyncQueue: [] as PendingSyncMutation[],
    sortOption: "title" as SortOption,
  };
}

/**
 * Cancels scheduled OS notifications for a set of items. Must be called outside `set()`.
 */
export function cancelLocalItemNotifications(
  items: ReadonlyArray<SavedItem>
): void {
  for (const it of items) {
    if (it.reminderNotificationId) {
      cancelDeadlineNotification(it.reminderNotificationId);
    }
  }
}
