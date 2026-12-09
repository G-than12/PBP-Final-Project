import {
  Collection,
  PendingSyncMutation,
  SavedItem,
  SyncEntityType,
  SyncMutationOperation,
  SyncTombstone,
} from "../types/models";
import { sanitizeCollectionHierarchy } from "./collectionHierarchy";

export const TOMBSTONE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const BASE_RETRY_DELAY_MS = 5000;
export const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;
export const AUTO_PULL_COOLDOWN_MS = 3 * 60 * 1000;
export const AUTO_PULL_FAILURE_COOLDOWN_MS = 60 * 1000;

export function shouldAutoPullCloudSync(params: {
  isConfigured: boolean;
  isOnboarded: boolean;
  cloudSyncEnabled: boolean;
  isAppActive: boolean;
  now: number;
  lastCloudSyncAt?: number | null;
  lastAutoPullAttemptAt?: number | null;
  cooldownMs?: number;
  failureCooldownMs?: number;
  force?: boolean;
}): boolean {
  if (!params.isConfigured || !params.isOnboarded || !params.cloudSyncEnabled) {
    return false;
  }
  if (!params.isAppActive) {
    return false;
  }
  if (params.force) {
    return true;
  }

  const cooldownMs = params.cooldownMs ?? AUTO_PULL_COOLDOWN_MS;
  const failureCooldownMs =
    params.failureCooldownMs ?? AUTO_PULL_FAILURE_COOLDOWN_MS;

  if (
    typeof params.lastCloudSyncAt === "number" &&
    Number.isFinite(params.lastCloudSyncAt) &&
    params.now - params.lastCloudSyncAt < cooldownMs
  ) {
    return false;
  }

  if (
    typeof params.lastAutoPullAttemptAt === "number" &&
    Number.isFinite(params.lastAutoPullAttemptAt) &&
    params.now - params.lastAutoPullAttemptAt < failureCooldownMs
  ) {
    return false;
  }

  return true;
}

export interface RemoteCollectionRecord {
  collection: Collection;
  updatedAt: number;
  deletedAt: number | null;
}

export interface RemoteItemRecord {
  item: SavedItem;
  updatedAt: number;
  deletedAt: number | null;
}

export interface CollectionPushCandidate {
  collection: Collection;
  updatedAt: number;
  deletedAt: number | null;
}

export interface ItemPushCandidate {
  item: SavedItem;
  updatedAt: number;
  deletedAt: number | null;
}

// Valid millisecond timestamp bounds (year 1970 through year 9999; well within JS Date ±8.64e15)
export const MIN_VALID_TIMESTAMP_MS = 0;
export const MAX_VALID_TIMESTAMP_MS = 253_402_300_799_999;

export function parseTimestampMs(value: unknown): number | null {
  let ms: number | null = null;
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    ms = Number.isFinite(value) ? value : null;
  } else if (value instanceof Date) {
    const t = value.getTime();
    ms = Number.isFinite(t) ? t : null;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^-?\d+$/.test(trimmed)) {
      const parsedNum = Number(trimmed);
      ms = Number.isFinite(parsedNum) ? parsedNum : null;
    } else {
      const parsedDate = Date.parse(trimmed);
      ms = Number.isFinite(parsedDate) ? parsedDate : null;
    }
  }
  if (ms === null) return null;
  if (ms < MIN_VALID_TIMESTAMP_MS || ms > MAX_VALID_TIMESTAMP_MS) {
    return null;
  }
  return ms;
}

export function getEntityUpdatedAt(entity: {
  updatedAt?: number;
  createdAt: number;
}): number {
  if (typeof entity.updatedAt === "number" && Number.isFinite(entity.updatedAt)) {
    return entity.updatedAt;
  }
  return Number.isFinite(entity.createdAt) ? entity.createdAt : 0;
}

export function buildSyncMutationKey(
  entityType: SyncEntityType,
  entityId: string
): string {
  return `${entityType}:${entityId}`;
}

export function computeRetryDelayMs(retryCount: number): number {
  if (retryCount <= 0) return 0;
  const exp = BASE_RETRY_DELAY_MS * Math.pow(2, retryCount - 1);
  return Math.min(MAX_RETRY_DELAY_MS, exp);
}

export function getNextRetryAt(mutation: PendingSyncMutation): number {
  if (mutation.retryCount <= 0 || !mutation.lastAttemptAt) {
    return mutation.timestamp;
  }
  return mutation.lastAttemptAt + computeRetryDelayMs(mutation.retryCount);
}

export interface SyncMutationInput {
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncMutationOperation;
  timestamp: number;
}

export interface TombstoneEntryInput {
  id: string;
  timestamp: number;
}

export function enqueueSyncMutations(
  queue: readonly PendingSyncMutation[],
  inputs: ReadonlyArray<SyncMutationInput>
): PendingSyncMutation[] {
  if (inputs.length === 0) return [...queue];

  const byKey = new Map<string, PendingSyncMutation>();
  for (const mutation of queue) {
    const existing = byKey.get(mutation.key);
    if (!existing || mutation.timestamp >= existing.timestamp) {
      byKey.set(mutation.key, mutation);
    }
  }

  for (const input of inputs) {
    const key = buildSyncMutationKey(input.entityType, input.entityId);
    const existing = byKey.get(key);
    if (existing && existing.timestamp > input.timestamp) {
      continue;
    }

    byKey.delete(key);
    byKey.set(key, {
      key,
      entityType: input.entityType,
      entityId: input.entityId,
      operation: input.operation,
      timestamp: input.timestamp,
      retryCount: 0,
    });
  }

  return Array.from(byKey.values());
}

export function enqueueSyncMutation(
  queue: readonly PendingSyncMutation[],
  input: SyncMutationInput
): PendingSyncMutation[] {
  return enqueueSyncMutations(queue, [input]);
}

function getOperationOrderWeight(mutation: PendingSyncMutation): number {
  if (mutation.entityType === "collection" && mutation.operation === "upsert") {
    return 0;
  }
  if (mutation.entityType === "item" && mutation.operation === "upsert") {
    return 1;
  }
  if (mutation.entityType === "item" && mutation.operation === "delete") {
    return 2;
  }
  return 3;
}

export function getReadySyncMutations(
  queue: readonly PendingSyncMutation[],
  now: number
): PendingSyncMutation[] {
  return queue
    .filter((m) => getNextRetryAt(m) <= now)
    .sort((a, b) => {
      const weightDiff = getOperationOrderWeight(a) - getOperationOrderWeight(b);
      if (weightDiff !== 0) return weightDiff;
      return a.timestamp - b.timestamp;
    });
}

export function getEarliestNextRetryAt(
  queue: readonly PendingSyncMutation[]
): number | null {
  if (queue.length === 0) return null;
  let earliest = Infinity;
  for (const mutation of queue) {
    const candidate = getNextRetryAt(mutation);
    if (candidate < earliest) {
      earliest = candidate;
    }
  }
  return Number.isFinite(earliest) ? earliest : null;
}

export function markMutationSucceeded(
  queue: readonly PendingSyncMutation[],
  key: string,
  syncedTimestamp: number
): PendingSyncMutation[] {
  return queue.filter((m) => {
    if (m.key !== key) return true;
    // Keep newer mutations that arrived while the request was in flight
    return m.timestamp > syncedTimestamp;
  });
}

export function markMutationFailed(
  queue: readonly PendingSyncMutation[],
  key: string,
  attemptTimestamp: number,
  failedAt: number,
  errorMessage: string
): PendingSyncMutation[] {
  return queue.map((m) => {
    if (m.key !== key) return m;
    if (m.timestamp > attemptTimestamp) {
      return m;
    }
    return {
      ...m,
      retryCount: m.retryCount + 1,
      lastAttemptAt: failedAt,
      lastError: errorMessage,
    };
  });
}

export function recordTombstones(
  tombstones: readonly SyncTombstone[],
  entries: ReadonlyArray<TombstoneEntryInput>
): SyncTombstone[] {
  if (entries.length === 0) return [...tombstones];

  const byId = new Map<string, SyncTombstone>();
  for (const tomb of tombstones) {
    const prev = byId.get(tomb.id);
    if (!prev) {
      byId.set(tomb.id, tomb);
    } else {
      byId.set(tomb.id, {
        id: tomb.id,
        deletedAt: Math.max(prev.deletedAt, tomb.deletedAt),
        updatedAt: Math.max(prev.updatedAt, tomb.updatedAt),
      });
    }
  }

  for (const entry of entries) {
    const existing = byId.get(entry.id);
    const next: SyncTombstone = existing
      ? {
          id: entry.id,
          deletedAt: Math.max(existing.deletedAt, entry.timestamp),
          updatedAt: Math.max(existing.updatedAt, entry.timestamp),
        }
      : {
          id: entry.id,
          deletedAt: entry.timestamp,
          updatedAt: entry.timestamp,
        };
    byId.delete(entry.id);
    byId.set(entry.id, next);
  }

  return Array.from(byId.values());
}

export function recordTombstone(
  tombstones: readonly SyncTombstone[],
  id: string,
  timestamp: number
): SyncTombstone[] {
  return recordTombstones(tombstones, [{ id, timestamp }]);
}

export function removeTombstones(
  tombstones: readonly SyncTombstone[],
  ids: Iterable<string>
): SyncTombstone[] {
  const byId = new Map<string, SyncTombstone>();
  for (const tomb of tombstones) {
    const prev = byId.get(tomb.id);
    if (!prev || tomb.deletedAt > prev.deletedAt) {
      byId.set(tomb.id, tomb);
    }
  }
  for (const id of ids) {
    byId.delete(id);
  }
  return Array.from(byId.values());
}

export function removeTombstone(
  tombstones: readonly SyncTombstone[],
  id: string
): SyncTombstone[] {
  return removeTombstones(tombstones, [id]);
}

export function pruneTombstones(
  tombstones: readonly SyncTombstone[],
  protectedIds: ReadonlySet<string>,
  now: number,
  retentionMs: number = TOMBSTONE_RETENTION_MS
): SyncTombstone[] {
  return tombstones.filter(
    (t) => protectedIds.has(t.id) || now - t.deletedAt <= retentionMs
  );
}

export function mergeCollectionsWithTombstones(params: {
  localCollections: readonly Collection[];
  localTombstones: readonly SyncTombstone[];
  remoteRecords: readonly RemoteCollectionRecord[];
  systemCollection: Collection;
  pendingCollectionIds?: ReadonlySet<string>;
  now?: number;
}): {
  collections: Collection[];
  tombstones: SyncTombstone[];
  collectionsToPush: CollectionPushCandidate[];
} {
  const {
    localCollections,
    localTombstones,
    remoteRecords,
    systemCollection,
    pendingCollectionIds = new Set<string>(),
    now = Date.now(),
  } = params;

  const localLiveMap = new Map<string, Collection>();
  for (const col of localCollections) {
    localLiveMap.set(col.id, col);
  }

  const localTombMap = new Map<string, SyncTombstone>();
  for (const tomb of localTombstones) {
    const prev = localTombMap.get(tomb.id);
    if (!prev || tomb.deletedAt > prev.deletedAt) {
      localTombMap.set(tomb.id, tomb);
    }
  }

  const remoteMap = new Map<string, RemoteCollectionRecord>();
  for (const rec of remoteRecords) {
    remoteMap.set(rec.collection.id, rec);
  }

  const allIds = new Set<string>([
    ...localLiveMap.keys(),
    ...localTombMap.keys(),
    ...remoteMap.keys(),
  ]);

  const rawLiveCollections: Collection[] = [];
  const rawTombstones: SyncTombstone[] = [];
  const pushMap = new Map<string, CollectionPushCandidate>();

  for (const id of allIds) {
    const localLive = localLiveMap.get(id);
    const localTomb = localTombMap.get(id);
    const remote = remoteMap.get(id);
    const isSystemCol =
      id === systemCollection.id ||
      Boolean(localLive?.isSystem) ||
      Boolean(remote?.collection.isSystem);

    // Resolve local effective state (live vs tombstone)
    let localState:
      | { kind: "live"; col: Collection; ts: number }
      | { kind: "deleted"; ts: number }
      | null = null;

    if (localLive && localTomb && !isSystemCol) {
      const liveTs = getEntityUpdatedAt(localLive);
      const tombTs = Math.max(localTomb.deletedAt, localTomb.updatedAt);
      if (liveTs > tombTs) {
        localState = { kind: "live", col: { ...localLive, updatedAt: liveTs, deletedAt: null }, ts: liveTs };
      } else {
        localState = { kind: "deleted", ts: tombTs };
      }
    } else if (localLive) {
      const liveTs = getEntityUpdatedAt(localLive);
      localState = { kind: "live", col: { ...localLive, updatedAt: liveTs, deletedAt: null }, ts: liveTs };
    } else if (localTomb && !isSystemCol) {
      localState = {
        kind: "deleted",
        ts: Math.max(localTomb.deletedAt, localTomb.updatedAt),
      };
    }

    // Resolve remote effective state
    let remoteState:
      | { kind: "live"; col: Collection; ts: number }
      | { kind: "deleted"; col: Collection; ts: number }
      | null = null;

    if (remote) {
      const baseTs = Math.max(remote.updatedAt, getEntityUpdatedAt(remote.collection));
      if (remote.deletedAt !== null && !isSystemCol) {
        const delTs = Math.max(remote.deletedAt, baseTs);
        remoteState = { kind: "deleted", col: remote.collection, ts: delTs };
      } else {
        remoteState = {
          kind: "live",
          col: { ...remote.collection, updatedAt: baseTs, deletedAt: null },
          ts: baseTs,
        };
      }
    }

    if (localState && remoteState) {
      if (localState.kind === "deleted" && remoteState.kind === "deleted") {
        const maxTs = Math.max(localState.ts, remoteState.ts);
        rawTombstones.push({ id, deletedAt: maxTs, updatedAt: maxTs });
        if (localState.ts > remoteState.ts) {
          pushMap.set(id, {
            collection: remoteState.col,
            updatedAt: localState.ts,
            deletedAt: localState.ts,
          });
        }
      } else if (localState.kind === "deleted" && remoteState.kind === "live") {
        // Delete wins when newer or equal timestamp
        if (localState.ts >= remoteState.ts) {
          rawTombstones.push({ id, deletedAt: localState.ts, updatedAt: localState.ts });
          pushMap.set(id, {
            collection: remoteState.col,
            updatedAt: localState.ts,
            deletedAt: localState.ts,
          });
        } else {
          rawLiveCollections.push(remoteState.col);
        }
      } else if (localState.kind === "live" && remoteState.kind === "deleted") {
        if (localState.ts > remoteState.ts) {
          rawLiveCollections.push(localState.col);
          pushMap.set(id, {
            collection: localState.col,
            updatedAt: localState.ts,
            deletedAt: null,
          });
        } else {
          rawTombstones.push({ id, deletedAt: remoteState.ts, updatedAt: remoteState.ts });
        }
      } else if (localState.kind === "live" && remoteState.kind === "live") {
        if (localState.ts >= remoteState.ts) {
          rawLiveCollections.push(localState.col);
          if (localState.ts > remoteState.ts || pendingCollectionIds.has(id)) {
            pushMap.set(id, {
              collection: localState.col,
              updatedAt: localState.ts,
              deletedAt: null,
            });
          }
        } else {
          rawLiveCollections.push(remoteState.col);
        }
      }
    } else if (localState) {
      if (localState.kind === "live") {
        rawLiveCollections.push(localState.col);
        pushMap.set(id, {
          collection: localState.col,
          updatedAt: localState.ts,
          deletedAt: null,
        });
      } else {
        rawTombstones.push({ id, deletedAt: localState.ts, updatedAt: localState.ts });
      }
    } else if (remoteState) {
      if (remoteState.kind === "live") {
        rawLiveCollections.push(remoteState.col);
      } else {
        rawTombstones.push({ id, deletedAt: remoteState.ts, updatedAt: remoteState.ts });
      }
    }
  }

  let mergedCollections = sanitizeCollectionHierarchy(rawLiveCollections);
  if (
    !mergedCollections.some(
      (c) => c.id === systemCollection.id || c.isSystem
    )
  ) {
    mergedCollections = [
      { ...systemCollection, updatedAt: systemCollection.createdAt, deletedAt: null },
      ...mergedCollections,
    ];
    pushMap.set(systemCollection.id, {
      collection: mergedCollections[0],
      updatedAt: getEntityUpdatedAt(mergedCollections[0]),
      deletedAt: null,
    });
  }

  // Ensure hierarchy repairs (e.g. flattened parentId after parent deletion) sync back up
  const preSanitizeParentMap = new Map(
    rawLiveCollections.map((c) => [c.id, c.parentId ?? null])
  );
  mergedCollections = mergedCollections.map((col) => {
    const prevParent = preSanitizeParentMap.get(col.id);
    if (prevParent !== undefined && prevParent !== (col.parentId ?? null)) {
      const updated = { ...col, updatedAt: Math.max(getEntityUpdatedAt(col), now) };
      pushMap.set(updated.id, {
        collection: updated,
        updatedAt: updated.updatedAt,
        deletedAt: null,
      });
      return updated;
    }
    return col;
  });

  const prunedTombstones = pruneTombstones(rawTombstones, pendingCollectionIds, now);

  return {
    collections: mergedCollections,
    tombstones: prunedTombstones,
    collectionsToPush: Array.from(pushMap.values()),
  };
}

export function mergeItemsWithTombstones(params: {
  localItems: readonly SavedItem[];
  localTombstones: readonly SyncTombstone[];
  remoteRecords: readonly RemoteItemRecord[];
  validCollectionIds: ReadonlySet<string>;
  fallbackCollectionId: string;
  pendingItemIds?: ReadonlySet<string>;
  now?: number;
}): {
  items: SavedItem[];
  tombstones: SyncTombstone[];
  itemsToPush: ItemPushCandidate[];
} {
  const {
    localItems,
    localTombstones,
    remoteRecords,
    validCollectionIds,
    fallbackCollectionId,
    pendingItemIds = new Set<string>(),
    now = Date.now(),
  } = params;

  const localLiveMap = new Map<string, SavedItem>();
  for (const item of localItems) {
    localLiveMap.set(item.id, item);
  }

  const localTombMap = new Map<string, SyncTombstone>();
  for (const tomb of localTombstones) {
    const prev = localTombMap.get(tomb.id);
    if (!prev || tomb.deletedAt > prev.deletedAt) {
      localTombMap.set(tomb.id, tomb);
    }
  }

  const remoteMap = new Map<string, RemoteItemRecord>();
  for (const rec of remoteRecords) {
    remoteMap.set(rec.item.id, rec);
  }

  const allIds = new Set<string>([
    ...localLiveMap.keys(),
    ...localTombMap.keys(),
    ...remoteMap.keys(),
  ]);

  const mergedItems: SavedItem[] = [];
  const rawTombstones: SyncTombstone[] = [];
  const pushMap = new Map<string, ItemPushCandidate>();

  for (const id of allIds) {
    const localLive = localLiveMap.get(id);
    const localTomb = localTombMap.get(id);
    const remote = remoteMap.get(id);

    let localState:
      | { kind: "live"; item: SavedItem; ts: number }
      | { kind: "deleted"; ts: number }
      | null = null;

    if (localLive && localTomb) {
      const liveTs = getEntityUpdatedAt(localLive);
      const tombTs = Math.max(localTomb.deletedAt, localTomb.updatedAt);
      if (liveTs > tombTs) {
        localState = {
          kind: "live",
          item: { ...localLive, updatedAt: liveTs, deletedAt: null },
          ts: liveTs,
        };
      } else {
        localState = { kind: "deleted", ts: tombTs };
      }
    } else if (localLive) {
      const liveTs = getEntityUpdatedAt(localLive);
      localState = {
        kind: "live",
        item: { ...localLive, updatedAt: liveTs, deletedAt: null },
        ts: liveTs,
      };
    } else if (localTomb) {
      localState = {
        kind: "deleted",
        ts: Math.max(localTomb.deletedAt, localTomb.updatedAt),
      };
    }

    let remoteState:
      | { kind: "live"; item: SavedItem; ts: number }
      | { kind: "deleted"; item: SavedItem; ts: number }
      | null = null;

    if (remote) {
      const baseTs = Math.max(remote.updatedAt, getEntityUpdatedAt(remote.item));
      if (remote.deletedAt !== null) {
        const delTs = Math.max(remote.deletedAt, baseTs);
        remoteState = { kind: "deleted", item: remote.item, ts: delTs };
      } else {
        remoteState = {
          kind: "live",
          item: { ...remote.item, updatedAt: baseTs, deletedAt: null },
          ts: baseTs,
        };
      }
    }

    let winningLive: SavedItem | null = null;
    let shouldPushLive = false;

    if (localState && remoteState) {
      if (localState.kind === "deleted" && remoteState.kind === "deleted") {
        const maxTs = Math.max(localState.ts, remoteState.ts);
        rawTombstones.push({ id, deletedAt: maxTs, updatedAt: maxTs });
        if (localState.ts > remoteState.ts) {
          pushMap.set(id, {
            item: remoteState.item,
            updatedAt: localState.ts,
            deletedAt: localState.ts,
          });
        }
      } else if (localState.kind === "deleted" && remoteState.kind === "live") {
        if (localState.ts >= remoteState.ts) {
          rawTombstones.push({ id, deletedAt: localState.ts, updatedAt: localState.ts });
          pushMap.set(id, {
            item: remoteState.item,
            updatedAt: localState.ts,
            deletedAt: localState.ts,
          });
        } else {
          winningLive = remoteState.item;
        }
      } else if (localState.kind === "live" && remoteState.kind === "deleted") {
        if (localState.ts > remoteState.ts) {
          winningLive = localState.item;
          shouldPushLive = true;
        } else {
          rawTombstones.push({ id, deletedAt: remoteState.ts, updatedAt: remoteState.ts });
        }
      } else if (localState.kind === "live" && remoteState.kind === "live") {
        if (localState.ts >= remoteState.ts) {
          winningLive = localState.item;
          shouldPushLive =
            localState.ts > remoteState.ts || pendingItemIds.has(id);
        } else {
          winningLive = remoteState.item;
        }
      }
    } else if (localState) {
      if (localState.kind === "live") {
        winningLive = localState.item;
        shouldPushLive = true;
      } else {
        rawTombstones.push({ id, deletedAt: localState.ts, updatedAt: localState.ts });
      }
    } else if (remoteState) {
      if (remoteState.kind === "live") {
        winningLive = remoteState.item;
      } else {
        rawTombstones.push({ id, deletedAt: remoteState.ts, updatedAt: remoteState.ts });
      }
    }

    if (winningLive) {
      let resolved = winningLive;
      if (!validCollectionIds.has(resolved.collectionId)) {
        resolved = {
          ...resolved,
          collectionId: fallbackCollectionId,
          updatedAt: Math.max(getEntityUpdatedAt(resolved), now),
        };
        shouldPushLive = true;
      }
      mergedItems.push(resolved);
      if (shouldPushLive) {
        pushMap.set(id, {
          item: resolved,
          updatedAt: getEntityUpdatedAt(resolved),
          deletedAt: null,
        });
      }
    }
  }

  mergedItems.sort((a, b) => b.createdAt - a.createdAt);
  const prunedTombstones = pruneTombstones(rawTombstones, pendingItemIds, now);

  return {
    items: mergedItems,
    tombstones: prunedTombstones,
    itemsToPush: Array.from(pushMap.values()),
  };
}

export type WorkspaceSessionAction =
  | { type: "none" }
  | { type: "clear_cloud_workspace" }
  | { type: "bind_owner"; userId: string; projectUrl: string | null }
  | { type: "switch_owner_and_clear"; userId: string; projectUrl: string | null };

/**
 * Decides how the local workspace should react to the current Supabase auth session:
 * - Clears leftover cloud-owned data when unauthenticated (`activeUserId === null`).
 * - Clears and switches ownership when a different user or Supabase project signs in.
 * - Preserves pure guest/offline data when no cloud ownership or sync history exists.
 */
export function resolveAuthWorkspaceAction(params: {
  activeUserId: string | null;
  currentProjectUrl: string | null;
  storedOwnerUserId: string | null;
  storedProjectUrl: string | null;
  cloudSyncEnabled: boolean;
  lastCloudSyncAt?: number | null;
}): WorkspaceSessionAction {
  const normalizedProject = params.currentProjectUrl?.trim() || null;
  const storedProject = params.storedProjectUrl?.trim() || null;
  const hasCloudState = Boolean(
    params.storedOwnerUserId ||
      params.cloudSyncEnabled ||
      (typeof params.lastCloudSyncAt === "number" &&
        Number.isFinite(params.lastCloudSyncAt))
  );

  if (!params.activeUserId) {
    return hasCloudState ? { type: "clear_cloud_workspace" } : { type: "none" };
  }

  const differentOwner = Boolean(
    params.storedOwnerUserId && params.storedOwnerUserId !== params.activeUserId
  );
  const differentProject = Boolean(
    storedProject && normalizedProject && storedProject !== normalizedProject
  );

  if (differentOwner || differentProject) {
    return {
      type: "switch_owner_and_clear",
      userId: params.activeUserId,
      projectUrl: normalizedProject,
    };
  }

  if (
    params.storedOwnerUserId !== params.activeUserId ||
    storedProject !== normalizedProject
  ) {
    return {
      type: "bind_owner",
      userId: params.activeUserId,
      projectUrl: normalizedProject,
    };
  }

  return { type: "none" };
}

export interface ParsedAuthRedirectUrl {
  isRecovery: boolean;
  accessToken?: string;
  refreshToken?: string;
  code?: string;
  tokenHash?: string;
  type?: string;
  error?: string;
  errorDescription?: string;
}

export type ParsedAuthRecoveryUrl = ParsedAuthRedirectUrl;

/**
 * Parses Supabase OAuth / recovery callback parameters from URL query string or hash fragment.
 */
export function parseSupabaseAuthRedirectUrl(url: string): ParsedAuthRedirectUrl {
  if (!url || typeof url !== "string") {
    return { isRecovery: false };
  }

  const hashIdx = url.indexOf("#");
  const queryIdx = url.indexOf("?");
  const queryStr =
    queryIdx !== -1
      ? url.slice(queryIdx + 1, hashIdx !== -1 && hashIdx > queryIdx ? hashIdx : undefined)
      : "";
  const hashStr = hashIdx !== -1 ? url.slice(hashIdx + 1) : "";

  const queryParams = new URLSearchParams(queryStr);
  const hashParams = new URLSearchParams(hashStr);

  const getParam = (key: string): string | undefined =>
    hashParams.get(key) || queryParams.get(key) || undefined;

  const type = getParam("type")?.toLowerCase();
  const accessToken = getParam("access_token");
  const refreshToken = getParam("refresh_token");
  const code = getParam("code");
  const tokenHash = getParam("token_hash");
  const error = getParam("error");
  const errorDescription = getParam("error_description");

  const hasRecoveryProof = Boolean(
    tokenHash || code || (accessToken && refreshToken)
  );
  const isRecovery = type === "recovery" && hasRecoveryProof;

  return {
    isRecovery,
    accessToken,
    refreshToken,
    code,
    tokenHash,
    type,
    error,
    errorDescription,
  };
}

/**
 * Parses Supabase recovery callback parameters from either URL query string or hash fragment.
 */
export function parseAuthRecoveryUrl(url: string): ParsedAuthRecoveryUrl {
  return parseSupabaseAuthRedirectUrl(url);
}
