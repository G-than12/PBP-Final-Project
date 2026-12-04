import {
  AppSettings,
  Collection,
  SavedItem,
  SyncTombstone,
} from "../types/models";
import { sanitizeCollectionHierarchy } from "./collectionHierarchy";
import {
  getEntityUpdatedAt,
  parseTimestampMs,
  recordTombstone,
} from "./syncMerge";

export type BackupImportMode = "merge" | "replace";

export interface ParsedBackupData {
  app?: string;
  version?: string;
  exportedAt?: string;
  collections: Collection[];
  items: SavedItem[];
  settings: Partial<AppSettings>;
}

export interface BackupMergeResult {
  collections: Collection[];
  items: SavedItem[];
  deletedCollections: SyncTombstone[];
  deletedItems: SyncTombstone[];
  touchedCollectionIds: string[];
  touchedItemIds: string[];
  deletedCollectionIds: string[];
  deletedItemIds: string[];
  addedCollectionCount: number;
  updatedCollectionCount: number;
  skippedOlderCollectionCount: number;
  addedItemCount: number;
  updatedItemCount: number;
  skippedOlderItemCount: number;
}

const DEFAULT_COLLECTION_COLOR = "#8FC9FF";

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function sanitizeBackupCollections(
  rawList: unknown[],
  systemCollection: Collection,
  fallbackNow: number
): Collection[] {
  const byId = new Map<string, Collection>();

  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
    if (!rawId) continue;

    const isSys = rawId === systemCollection.id || Boolean(obj.isSystem);
    const createdAt = parseTimestampMs(obj.createdAt) ?? fallbackNow;
    const updatedAt = Math.max(
      parseTimestampMs(obj.updatedAt) ?? createdAt,
      createdAt
    );

    const candidate: Collection = {
      id: rawId,
      name:
        typeof obj.name === "string" && obj.name.trim()
          ? obj.name.trim()
          : isSys
          ? systemCollection.name
          : "Koleksi",
      color:
        typeof obj.color === "string" && obj.color.trim()
          ? obj.color.trim()
          : DEFAULT_COLLECTION_COLOR,
      icon:
        typeof obj.icon === "string" && obj.icon.trim()
          ? obj.icon.trim()
          : isSys
          ? systemCollection.icon
          : "folder",
      isSystem: isSys,
      parentId: isSys
        ? null
        : typeof obj.parentId === "string" && obj.parentId.trim()
        ? obj.parentId.trim()
        : null,
      createdAt,
      updatedAt,
      deletedAt: null,
    };

    const existing = byId.get(rawId);
    if (!existing || getEntityUpdatedAt(candidate) > getEntityUpdatedAt(existing)) {
      byId.set(rawId, candidate);
    }
  }

  return Array.from(byId.values());
}

function sanitizeBackupItems(
  rawList: unknown[],
  fallbackNow: number
): SavedItem[] {
  const byId = new Map<string, SavedItem>();

  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
    if (!rawId) continue;

    const url = typeof obj.url === "string" ? obj.url.trim() : "";
    const title =
      typeof obj.title === "string" && obj.title.trim()
        ? obj.title.trim()
        : url || "Tautan";

    const createdAt = parseTimestampMs(obj.createdAt) ?? fallbackNow;
    const updatedAt = Math.max(
      parseTimestampMs(obj.updatedAt) ?? createdAt,
      createdAt
    );
    const deadline = parseTimestampMs(obj.deadline);
    const customReminderTime = parseTimestampMs(obj.customReminderTime);
    const reminderTiming =
      obj.reminderTiming === "h3" ||
      obj.reminderTiming === "h1" ||
      obj.reminderTiming === "h0" ||
      obj.reminderTiming === "custom"
        ? obj.reminderTiming
        : null;

    const candidate: SavedItem = {
      id: rawId,
      url,
      title,
      description: typeof obj.description === "string" ? obj.description : "",
      source:
        typeof obj.source === "string" && obj.source.trim()
          ? obj.source.trim()
          : "Web",
      collectionId:
        typeof obj.collectionId === "string" && obj.collectionId.trim()
          ? obj.collectionId.trim()
          : "inbox",
      isPinned: Boolean(obj.isPinned),
      isReviewed: Boolean(obj.isReviewed),
      tags: sanitizeStringArray(obj.tags),
      notes: typeof obj.notes === "string" ? obj.notes : "",
      createdAt,
      updatedAt,
      deletedAt: null,
      image: typeof obj.image === "string" && obj.image.trim() ? obj.image : undefined,
      author: typeof obj.author === "string" && obj.author.trim() ? obj.author : undefined,
      deadline,
      reminderTiming,
      // Local OS notification IDs from another export session/device are invalid locally
      reminderNotificationId: null,
      customReminderTime,
    };

    const existing = byId.get(rawId);
    if (!existing || getEntityUpdatedAt(candidate) > getEntityUpdatedAt(existing)) {
      byId.set(rawId, candidate);
    }
  }

  return Array.from(byId.values());
}

function sanitizeBackupSettings(raw: unknown): Partial<AppSettings> {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const settings: Partial<AppSettings> = {};

  if (typeof obj.darkMode === "boolean") {
    settings.darkMode = obj.darkMode;
  }
  if (
    Array.isArray(obj.homeTitle) &&
    obj.homeTitle.length === 2 &&
    typeof obj.homeTitle[0] === "string" &&
    typeof obj.homeTitle[1] === "string"
  ) {
    settings.homeTitle = [obj.homeTitle[0], obj.homeTitle[1]];
  }
  if (typeof obj.cloudSyncEnabled === "boolean") {
    settings.cloudSyncEnabled = obj.cloudSyncEnabled;
  }
  if (typeof obj.autoExtractMetadata === "boolean") {
    settings.autoExtractMetadata = obj.autoExtractMetadata;
  }
  if (typeof obj.notificationsEnabled === "boolean") {
    settings.notificationsEnabled = obj.notificationsEnabled;
  }

  return settings;
}

export function parseBackupJson(
  content: string,
  systemCollection: Collection,
  now: number = Date.now()
): ParsedBackupData {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new Error("Berkas cadangan bukan format JSON yang valid.");
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Format berkas cadangan tidak valid.");
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.collections)) {
    throw new Error("Format berkas tidak valid: Koleksi tidak ditemukan.");
  }

  const collections = sanitizeBackupCollections(
    obj.collections,
    systemCollection,
    now
  );
  const items = Array.isArray(obj.items)
    ? sanitizeBackupItems(obj.items, now)
    : [];

  return {
    app: typeof obj.app === "string" ? obj.app : undefined,
    version: typeof obj.version === "string" ? obj.version : undefined,
    exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : undefined,
    collections,
    items,
    settings: sanitizeBackupSettings(obj.settings),
  };
}

function hasSameReminderSchedule(a: SavedItem, b: SavedItem): boolean {
  return (
    (a.deadline ?? null) === (b.deadline ?? null) &&
    (a.reminderTiming ?? null) === (b.reminderTiming ?? null) &&
    (a.customReminderTime ?? null) === (b.customReminderTime ?? null)
  );
}

/**
 * Merges a parsed backup snapshot into local state using `updatedAt` LWW,
 * without deleting existing local items or overwriting newer local edits.
 * Items present only in backup (even if previously deleted locally) are restored.
 */
export function mergeBackupDatabase(params: {
  localCollections: readonly Collection[];
  localItems: readonly SavedItem[];
  localDeletedCollections: readonly SyncTombstone[];
  localDeletedItems: readonly SyncTombstone[];
  backupCollections: readonly Collection[];
  backupItems: readonly SavedItem[];
  systemCollection: Collection;
  now?: number;
}): BackupMergeResult {
  const {
    localCollections,
    localItems,
    localDeletedCollections,
    localDeletedItems,
    backupCollections,
    backupItems,
    systemCollection,
    now = Date.now(),
  } = params;

  const localColMap = new Map<string, Collection>();
  for (const col of localCollections) {
    localColMap.set(col.id, col);
  }

  const localColTombMap = new Map<string, SyncTombstone>();
  for (const tomb of localDeletedCollections) {
    const prev = localColTombMap.get(tomb.id);
    if (!prev || tomb.deletedAt > prev.deletedAt) {
      localColTombMap.set(tomb.id, tomb);
    }
  }

  const backupColMap = new Map<string, Collection>();
  for (const col of sanitizeBackupCollections([...backupCollections], systemCollection, now)) {
    backupColMap.set(col.id, col);
  }

  const allColIds = new Set<string>([
    ...localColMap.keys(),
    ...backupColMap.keys(),
  ]);

  const rawMergedCols: Collection[] = [];
  const touchedColIdSet = new Set<string>();
  let addedCollectionCount = 0;
  let updatedCollectionCount = 0;
  let skippedOlderCollectionCount = 0;

  for (const id of allColIds) {
    const local = localColMap.get(id);
    const backup = backupColMap.get(id);

    if (local && backup) {
      const isSys = id === systemCollection.id || Boolean(local.isSystem);
      if (isSys) {
        rawMergedCols.push({
          ...local,
          id: systemCollection.id,
          name: systemCollection.name,
          isSystem: true,
          parentId: null,
          updatedAt: getEntityUpdatedAt(local),
          deletedAt: null,
        });
        continue;
      }

      const localTs = getEntityUpdatedAt(local);
      const backupTs = getEntityUpdatedAt(backup);
      if (backupTs > localTs) {
        rawMergedCols.push({
          ...backup,
          updatedAt: backupTs,
          deletedAt: null,
        });
        touchedColIdSet.add(id);
        updatedCollectionCount += 1;
      } else {
        rawMergedCols.push({
          ...local,
          updatedAt: localTs,
          deletedAt: null,
        });
        skippedOlderCollectionCount += 1;
      }
    } else if (local) {
      rawMergedCols.push({
        ...local,
        updatedAt: getEntityUpdatedAt(local),
        deletedAt: null,
      });
    } else if (backup) {
      const backupTs = getEntityUpdatedAt(backup);
      const localTomb = localColTombMap.get(id);
      const resolvedTs = localTomb
        ? Math.max(backupTs, localTomb.deletedAt + 1, now)
        : backupTs;
      rawMergedCols.push({
        ...backup,
        updatedAt: resolvedTs,
        deletedAt: null,
      });
      touchedColIdSet.add(id);
      addedCollectionCount += 1;
    }
  }

  if (
    !rawMergedCols.some((c) => c.id === systemCollection.id || c.isSystem)
  ) {
    rawMergedCols.unshift({
      ...systemCollection,
      updatedAt: getEntityUpdatedAt(systemCollection),
      deletedAt: null,
    });
    touchedColIdSet.add(systemCollection.id);
  }

  const preSanitizeParentMap = new Map(
    rawMergedCols.map((c) => [c.id, c.parentId ?? null])
  );
  const sanitizedCols = sanitizeCollectionHierarchy(rawMergedCols).map((col) => {
    const prevParent = preSanitizeParentMap.get(col.id);
    if (prevParent !== undefined && prevParent !== (col.parentId ?? null)) {
      touchedColIdSet.add(col.id);
      return {
        ...col,
        updatedAt: Math.max(getEntityUpdatedAt(col), now),
        deletedAt: null,
      };
    }
    return {
      ...col,
      updatedAt: getEntityUpdatedAt(col),
      deletedAt: null,
    };
  });

  const validColIds = new Set(sanitizedCols.map((c) => c.id));
  const fallbackColId =
    sanitizedCols.find((c) => c.id === systemCollection.id || c.isSystem)?.id ||
    sanitizedCols[0]?.id ||
    systemCollection.id;

  const localItemMap = new Map<string, SavedItem>();
  for (const it of localItems) {
    localItemMap.set(it.id, it);
  }

  const localItemTombMap = new Map<string, SyncTombstone>();
  for (const tomb of localDeletedItems) {
    const prev = localItemTombMap.get(tomb.id);
    if (!prev || tomb.deletedAt > prev.deletedAt) {
      localItemTombMap.set(tomb.id, tomb);
    }
  }

  const backupItemMap = new Map<string, SavedItem>();
  for (const it of sanitizeBackupItems([...backupItems], now)) {
    backupItemMap.set(it.id, it);
  }

  const allItemIds = new Set<string>([
    ...localItemMap.keys(),
    ...backupItemMap.keys(),
  ]);

  const mergedItems: SavedItem[] = [];
  const touchedItemIdSet = new Set<string>();
  let addedItemCount = 0;
  let updatedItemCount = 0;
  let skippedOlderItemCount = 0;

  for (const id of allItemIds) {
    const local = localItemMap.get(id);
    const backup = backupItemMap.get(id);

    if (local && backup) {
      const localTs = getEntityUpdatedAt(local);
      const backupTs = getEntityUpdatedAt(backup);

      if (backupTs > localTs) {
        const preservedNotifId = hasSameReminderSchedule(local, backup)
          ? local.reminderNotificationId ?? null
          : null;
        const resolvedColId = validColIds.has(backup.collectionId)
          ? backup.collectionId
          : fallbackColId;
        const bumpedForColRepair =
          resolvedColId !== backup.collectionId
            ? Math.max(backupTs, now)
            : backupTs;

        mergedItems.push({
          ...backup,
          collectionId: resolvedColId,
          updatedAt: bumpedForColRepair,
          deletedAt: null,
          reminderNotificationId: preservedNotifId,
        });
        touchedItemIdSet.add(id);
        updatedItemCount += 1;
      } else {
        const resolvedColId = validColIds.has(local.collectionId)
          ? local.collectionId
          : fallbackColId;
        if (resolvedColId !== local.collectionId) {
          touchedItemIdSet.add(id);
        }
        mergedItems.push({
          ...local,
          collectionId: resolvedColId,
          updatedAt:
            resolvedColId !== local.collectionId
              ? Math.max(localTs, now)
              : localTs,
          deletedAt: null,
        });
        skippedOlderItemCount += 1;
      }
    } else if (local) {
      const localTs = getEntityUpdatedAt(local);
      const resolvedColId = validColIds.has(local.collectionId)
        ? local.collectionId
        : fallbackColId;
      if (resolvedColId !== local.collectionId) {
        touchedItemIdSet.add(id);
      }
      mergedItems.push({
        ...local,
        collectionId: resolvedColId,
        updatedAt:
          resolvedColId !== local.collectionId ? Math.max(localTs, now) : localTs,
        deletedAt: null,
      });
    } else if (backup) {
      const backupTs = getEntityUpdatedAt(backup);
      const localTomb = localItemTombMap.get(id);
      const resolvedColId = validColIds.has(backup.collectionId)
        ? backup.collectionId
        : fallbackColId;
      const resolvedTs = localTomb
        ? Math.max(backupTs, localTomb.deletedAt + 1, now)
        : resolvedColId !== backup.collectionId
        ? Math.max(backupTs, now)
        : backupTs;

      mergedItems.push({
        ...backup,
        collectionId: resolvedColId,
        updatedAt: resolvedTs,
        deletedAt: null,
        reminderNotificationId: null,
      });
      touchedItemIdSet.add(id);
      addedItemCount += 1;
    }
  }

  mergedItems.sort((a, b) => b.createdAt - a.createdAt);

  const mergedItemIdSet = new Set(mergedItems.map((it) => it.id));
  const nextDeletedCollections = localDeletedCollections.filter(
    (t) => !validColIds.has(t.id)
  );
  const nextDeletedItems = localDeletedItems.filter(
    (t) => !mergedItemIdSet.has(t.id)
  );

  return {
    collections: sanitizedCols,
    items: mergedItems,
    deletedCollections: nextDeletedCollections,
    deletedItems: nextDeletedItems,
    touchedCollectionIds: Array.from(touchedColIdSet),
    touchedItemIds: Array.from(touchedItemIdSet),
    deletedCollectionIds: [],
    deletedItemIds: [],
    addedCollectionCount,
    updatedCollectionCount,
    skippedOlderCollectionCount,
    addedItemCount,
    updatedItemCount,
    skippedOlderItemCount,
  };
}

/**
 * Replaces all local collections and items with the backup contents while creating
 * tombstones for removed local entities so Cloud Sync propagates the replacement cleanly.
 */
export function buildReplaceBackupDatabase(params: {
  localCollections: readonly Collection[];
  localItems: readonly SavedItem[];
  localDeletedCollections: readonly SyncTombstone[];
  localDeletedItems: readonly SyncTombstone[];
  backupCollections: readonly Collection[];
  backupItems: readonly SavedItem[];
  systemCollection: Collection;
  now?: number;
}): BackupMergeResult {
  const {
    localCollections,
    localItems,
    localDeletedCollections,
    localDeletedItems,
    backupCollections,
    backupItems,
    systemCollection,
    now = Date.now(),
  } = params;

  const sanitizedColsInput = sanitizeBackupCollections(
    [...backupCollections],
    systemCollection,
    now
  );
  if (
    !sanitizedColsInput.some(
      (c) => c.id === systemCollection.id || c.isSystem
    )
  ) {
    sanitizedColsInput.unshift({
      ...systemCollection,
      updatedAt: getEntityUpdatedAt(systemCollection),
      deletedAt: null,
    });
  }

  const cols = sanitizeCollectionHierarchy(sanitizedColsInput).map((c) => ({
    ...c,
    parentId: c.id === systemCollection.id || c.isSystem ? null : c.parentId ?? null,
    updatedAt: Math.max(getEntityUpdatedAt(c), now),
    deletedAt: null,
  }));

  const validColIds = new Set(cols.map((c) => c.id));
  const fallbackColId =
    cols.find((c) => c.id === systemCollection.id || c.isSystem)?.id ||
    cols[0]?.id ||
    systemCollection.id;

  const items = sanitizeBackupItems([...backupItems], now)
    .map((it) => ({
      ...it,
      collectionId: validColIds.has(it.collectionId)
        ? it.collectionId
        : fallbackColId,
      updatedAt: Math.max(getEntityUpdatedAt(it), now),
      deletedAt: null,
      reminderNotificationId: null,
    }))
    .sort((a, b) => b.createdAt - a.createdAt);

  const nextItemIds = new Set(items.map((it) => it.id));

  let nextDeletedCols = localDeletedCollections.filter(
    (t) => !validColIds.has(t.id)
  );
  const deletedCollectionIds: string[] = [];
  for (const localCol of localCollections) {
    if (localCol.id === systemCollection.id || localCol.isSystem) continue;
    if (!validColIds.has(localCol.id)) {
      nextDeletedCols = recordTombstone(nextDeletedCols, localCol.id, now);
      deletedCollectionIds.push(localCol.id);
    }
  }

  let nextDeletedItems = localDeletedItems.filter((t) => !nextItemIds.has(t.id));
  const deletedItemIds: string[] = [];
  for (const localItem of localItems) {
    if (!nextItemIds.has(localItem.id)) {
      nextDeletedItems = recordTombstone(nextDeletedItems, localItem.id, now);
      deletedItemIds.push(localItem.id);
    }
  }

  return {
    collections: cols,
    items,
    deletedCollections: nextDeletedCols,
    deletedItems: nextDeletedItems,
    touchedCollectionIds: cols.map((c) => c.id),
    touchedItemIds: items.map((it) => it.id),
    deletedCollectionIds,
    deletedItemIds,
    addedCollectionCount: cols.length,
    updatedCollectionCount: 0,
    skippedOlderCollectionCount: 0,
    addedItemCount: items.length,
    updatedItemCount: 0,
    skippedOlderItemCount: 0,
  };
}
