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
  recordTombstones,
} from "./syncMerge";
import { preserveFormattingDescription } from "./textCleaners";
import {
  isFetchableUrl,
  isImageUrl,
  isPrivateOrBlockedHost,
  normalizeUrl,
} from "./urlUtils";

const MAX_BACKUP_COLLECTIONS = 2_000;
const MAX_BACKUP_ITEMS = 20_000;
const MAX_BACKUP_SKEW_MS = 5 * 60 * 1000;
const SAFE_ENTITY_ID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const ICON_NAME_REGEX = /^[a-z0-9_-]{1,32}$/i;

function clampBackupTimestamp(ts: number, maxAllowed: number): number {
  return Math.min(ts, maxAllowed);
}

function isSafeBackupUrl(rawUrl: string): boolean {
  if (!isFetchableUrl(rawUrl)) return false;
  try {
    const parsed = new URL(normalizeUrl(rawUrl));
    return !isPrivateOrBlockedHost(parsed.hostname);
  } catch {
    return false;
  }
}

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
    const trimmed = entry.trim().slice(0, 64);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= 50) break;
  }
  return result;
}

function sanitizeBackupCollections(
  rawList: unknown[],
  systemCollection: Collection,
  fallbackNow: number
): Collection[] {
  const byId = new Map<string, Collection>();
  const maxAllowedTs = fallbackNow + MAX_BACKUP_SKEW_MS;

  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
    if (!rawId || !SAFE_ENTITY_ID_REGEX.test(rawId)) continue;

    const isSys = rawId === systemCollection.id;
    const rawCreatedAt = parseTimestampMs(obj.createdAt) ?? fallbackNow;
    const createdAt = clampBackupTimestamp(rawCreatedAt, maxAllowedTs);
    const rawUpdatedAt = Math.max(
      parseTimestampMs(obj.updatedAt) ?? createdAt,
      createdAt
    );
    const updatedAt = clampBackupTimestamp(rawUpdatedAt, maxAllowedTs);
    const rawColor = typeof obj.color === "string" ? obj.color.trim() : "";
    const rawIcon = typeof obj.icon === "string" ? obj.icon.trim() : "";
    const rawParentId =
      typeof obj.parentId === "string" ? obj.parentId.trim() : "";

    const candidate: Collection = {
      id: rawId,
      name:
        typeof obj.name === "string" && obj.name.trim()
          ? obj.name.trim().slice(0, 80)
          : isSys
          ? systemCollection.name
          : "Koleksi",
      color: HEX_COLOR_REGEX.test(rawColor) ? rawColor : DEFAULT_COLLECTION_COLOR,
      icon: ICON_NAME_REGEX.test(rawIcon)
        ? rawIcon
        : isSys
        ? systemCollection.icon
        : "folder",
      isSystem: isSys,
      parentId: isSys
        ? null
        : rawParentId && SAFE_ENTITY_ID_REGEX.test(rawParentId)
        ? rawParentId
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
  const maxAllowedTs = fallbackNow + MAX_BACKUP_SKEW_MS;

  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
    if (!rawId || !SAFE_ENTITY_ID_REGEX.test(rawId)) continue;

    const rawUrl = typeof obj.url === "string" ? obj.url.trim() : "";
    if (!rawUrl || !isSafeBackupUrl(rawUrl)) continue;
    const url = rawUrl.slice(0, 2048);

    const title =
      typeof obj.title === "string" && obj.title.trim()
        ? obj.title.trim().slice(0, 300)
        : url || "Tautan";

    const rawCreatedAt = parseTimestampMs(obj.createdAt) ?? fallbackNow;
    const createdAt = clampBackupTimestamp(rawCreatedAt, maxAllowedTs);
    const rawUpdatedAt = Math.max(
      parseTimestampMs(obj.updatedAt) ?? createdAt,
      createdAt
    );
    const updatedAt = clampBackupTimestamp(rawUpdatedAt, maxAllowedTs);
    const deadline = parseTimestampMs(obj.deadline);
    const customReminderTime = parseTimestampMs(obj.customReminderTime);
    const reminderTiming =
      obj.reminderTiming === "h3" ||
      obj.reminderTiming === "h1" ||
      obj.reminderTiming === "h0" ||
      obj.reminderTiming === "custom"
        ? obj.reminderTiming
        : null;

    const rawCollectionId =
      typeof obj.collectionId === "string" ? obj.collectionId.trim() : "";
    const rawImage = typeof obj.image === "string" ? obj.image.trim() : "";
    const rawDescription =
      typeof obj.description === "string"
        ? preserveFormattingDescription(obj.description.slice(0, 10_000))
        : "";

    const candidate: SavedItem = {
      id: rawId,
      url,
      title,
      description: rawDescription,
      source:
        typeof obj.source === "string" && obj.source.trim()
          ? obj.source.trim().slice(0, 50)
          : "Web",
      collectionId:
        rawCollectionId && SAFE_ENTITY_ID_REGEX.test(rawCollectionId)
          ? rawCollectionId
          : "inbox",
      isPinned: Boolean(obj.isPinned),
      isReviewed: Boolean(obj.isReviewed),
      tags: sanitizeStringArray(obj.tags),
      notes: typeof obj.notes === "string" ? obj.notes.slice(0, 10_000) : "",
      createdAt,
      updatedAt,
      deletedAt: null,
      image: rawImage && isImageUrl(rawImage) ? rawImage : undefined,
      author:
        typeof obj.author === "string" && obj.author.trim()
          ? obj.author.trim().slice(0, 120)
          : undefined,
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
    settings.homeTitle = [
      obj.homeTitle[0].slice(0, 120),
      obj.homeTitle[1].slice(0, 120),
    ];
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
  if (obj.app !== undefined && obj.app !== "SimpanIn") {
    throw new Error("Berkas cadangan bukan berasal dari SimpanIn.");
  }
  if (
    obj.version !== undefined &&
    (typeof obj.version !== "string" || !/^[12](?:\.\d+)*$/.test(obj.version.trim()))
  ) {
    throw new Error("Versi berkas cadangan tidak didukung.");
  }
  if (!Array.isArray(obj.collections)) {
    throw new Error("Format berkas tidak valid: Koleksi tidak ditemukan.");
  }
  if (obj.items !== undefined && !Array.isArray(obj.items)) {
    throw new Error("Format berkas tidak valid: Daftar tautan rusak.");
  }
  if (obj.collections.length > MAX_BACKUP_COLLECTIONS) {
    throw new Error("Jumlah koleksi dalam cadangan melebihi batas maksimal.");
  }
  if (Array.isArray(obj.items) && obj.items.length > MAX_BACKUP_ITEMS) {
    throw new Error("Jumlah tautan dalam cadangan melebihi batas maksimal.");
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
  if (!sanitizedColsInput.some((c) => c.id === systemCollection.id)) {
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

  const filteredCols = localDeletedCollections.filter(
    (t) => !validColIds.has(t.id)
  );
  const deletedCollectionIds: string[] = [];
  const colTombEntries: Array<{ id: string; timestamp: number }> = [];
  for (const localCol of localCollections) {
    if (localCol.id === systemCollection.id || localCol.isSystem) continue;
    if (!validColIds.has(localCol.id)) {
      deletedCollectionIds.push(localCol.id);
      colTombEntries.push({ id: localCol.id, timestamp: now });
    }
  }
  const nextDeletedCols = recordTombstones(filteredCols, colTombEntries);

  const filteredItems = localDeletedItems.filter((t) => !nextItemIds.has(t.id));
  const deletedItemIds: string[] = [];
  const itemTombEntries: Array<{ id: string; timestamp: number }> = [];
  for (const localItem of localItems) {
    if (!nextItemIds.has(localItem.id)) {
      deletedItemIds.push(localItem.id);
      itemTombEntries.push({ id: localItem.id, timestamp: now });
    }
  }
  const nextDeletedItems = recordTombstones(filteredItems, itemTombEntries);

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
