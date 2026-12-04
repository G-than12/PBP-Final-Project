import { useEffect } from "react";
import { AppState, AppStateStatus, Platform } from "react-native";
import { getSupabaseClient, isSupabaseConfigured } from "../lib/supabase";
import { useSimpanInStore, SYSTEM_COLLECTION } from "../store/useSimpanInStore";
import {
  deleteCollectionFromSupabase,
  deleteItemFromSupabase,
  getActiveSyncUserId,
  pushCollectionToSupabase,
  pushItemToSupabase,
  syncAllWithSupabase,
} from "./supabaseSync";
import {
  getEarliestNextRetryAt,
  getReadySyncMutations,
} from "../utils/syncMerge";

let activeFlushPromise: Promise<void> | null = null;
let activeFullSyncPromise: Promise<{
  collectionsCount: number;
  itemsCount: number;
}> | null = null;

/**
 * Flushes any due mutations in `pendingSyncQueue` against Supabase,
 * using exponential backoff per failed key when offline or transiently failing.
 */
export async function flushPendingSyncQueue(forceAll = false): Promise<void> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    if (!isSupabaseConfigured) return;

    const initialState = useSimpanInStore.getState();
    if (!initialState.settings.cloudSyncEnabled) return;
    if (initialState.pendingSyncQueue.length === 0) return;

    const userId = await getActiveSyncUserId();
    if (!userId) return;

    const now = Date.now();
    const targets = forceAll
      ? getReadySyncMutations(initialState.pendingSyncQueue, Number.MAX_SAFE_INTEGER)
      : getReadySyncMutations(initialState.pendingSyncQueue, now);

    for (const mutation of targets) {
      const latestState = useSimpanInStore.getState();
      if (!latestState.settings.cloudSyncEnabled) break;

      try {
        if (mutation.entityType === "collection") {
          if (mutation.operation === "upsert") {
            const col = latestState.collections.find(
              (c) => c.id === mutation.entityId
            );
            if (col) {
              await pushCollectionToSupabase(col);
            } else {
              const tomb = latestState.deletedCollections.find(
                (t) => t.id === mutation.entityId
              );
              if (tomb) {
                await deleteCollectionFromSupabase(
                  mutation.entityId,
                  tomb.deletedAt
                );
              }
            }
          } else {
            const tomb = latestState.deletedCollections.find(
              (t) => t.id === mutation.entityId
            );
            await deleteCollectionFromSupabase(
              mutation.entityId,
              tomb?.deletedAt ?? mutation.timestamp
            );
          }
        } else {
          if (mutation.operation === "upsert") {
            const item = latestState.items.find(
              (it) => it.id === mutation.entityId
            );
            if (item) {
              await pushItemToSupabase(item);
            } else {
              const tomb = latestState.deletedItems.find(
                (t) => t.id === mutation.entityId
              );
              if (tomb) {
                await deleteItemFromSupabase(mutation.entityId, tomb.deletedAt);
              }
            }
          } else {
            const tomb = latestState.deletedItems.find(
              (t) => t.id === mutation.entityId
            );
            await deleteItemFromSupabase(
              mutation.entityId,
              tomb?.deletedAt ?? mutation.timestamp
            );
          }
        }

        useSimpanInStore
          .getState()
          .recordQueueMutationResult(mutation.key, {
            status: "success",
            syncedTimestamp: mutation.timestamp,
          });
      } catch (err: any) {
        useSimpanInStore
          .getState()
          .recordQueueMutationResult(mutation.key, {
            status: "failed",
            attemptTimestamp: mutation.timestamp,
            failedAt: Date.now(),
            errorMessage: err?.message || "Gagal menyinkronkan ke cloud.",
          });
      }
    }
  })().finally(() => {
    activeFlushPromise = null;
  });

  return activeFlushPromise;
}

/**
 * Runs a full bidirectional reconciliation with Supabase:
 * respects `updatedAt` (LWW), enforces `deletedAt` tombstones,
 * reconciles queued offline operations, and avoids mid-flight overwrites.
 */
export async function runFullCloudSync(options?: {
  enableCloudSync?: boolean;
}): Promise<{ collectionsCount: number; itemsCount: number }> {
  if (activeFullSyncPromise) {
    return activeFullSyncPromise;
  }

  activeFullSyncPromise = (async () => {
    const syncStartedAt = Date.now();
    const state = useSimpanInStore.getState();

    const effectiveSettings = options?.enableCloudSync
      ? { ...state.settings, cloudSyncEnabled: true }
      : state.settings;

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

    const merged = await syncAllWithSupabase(
      state.collections,
      state.items,
      effectiveSettings,
      {
        deletedCollections: state.deletedCollections,
        deletedItems: state.deletedItems,
        pendingCollectionIds: pendingColIds,
        pendingItemIds: pendingItemIds,
        systemCollection: SYSTEM_COLLECTION,
      }
    );

    const syncedAt = Date.now();
    useSimpanInStore.getState().applyCloudSyncResult({
      collections: merged.collections,
      items: merged.items,
      deletedCollections: merged.deletedCollections,
      deletedItems: merged.deletedItems,
      syncStartedAt,
      syncedAt,
    });

    const latest = useSimpanInStore.getState();
    return {
      collectionsCount: latest.collections.length,
      itemsCount: latest.items.length,
    };
  })().finally(() => {
    activeFullSyncPromise = null;
  });

  return activeFullSyncPromise;
}

/**
 * Mounts inside RootLayout to process the offline retry queue automatically
 * whenever new mutations arrive, backoff elapses, app resumes, auth refreshes, or web regains connectivity.
 */
export function useCloudSyncLifecycle(): void {
  const cloudSyncEnabled = useSimpanInStore(
    (state) => state.settings.cloudSyncEnabled
  );
  const isOnboarded = useSimpanInStore((state) => state.isOnboarded);
  const pendingSyncQueue = useSimpanInStore((state) => state.pendingSyncQueue);

  useEffect(() => {
    if (!isSupabaseConfigured || !isOnboarded || !cloudSyncEnabled) return;
    if (pendingSyncQueue.length === 0) return;

    const earliest = getEarliestNextRetryAt(pendingSyncQueue);
    if (earliest === null) return;

    const delayMs = Math.max(0, earliest - Date.now());
    const timer = setTimeout(() => {
      flushPendingSyncQueue(false).catch(() => {});
    }, delayMs);

    return () => clearTimeout(timer);
  }, [cloudSyncEnabled, isOnboarded, pendingSyncQueue]);

  useEffect(() => {
    if (!isSupabaseConfigured || !isOnboarded || !cloudSyncEnabled) return;

    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === "active") {
        flushPendingSyncQueue(true).catch(() => {});
      }
    };

    const appStateSub = AppState.addEventListener("change", handleAppState);

    let removeOnlineListener: (() => void) | null = null;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const handleOnline = () => {
        flushPendingSyncQueue(true).catch(() => {});
      };
      window.addEventListener("online", handleOnline);
      removeOnlineListener = () => window.removeEventListener("online", handleOnline);
    }

    let unsubscribeAuth: (() => void) | null = null;
    const client = getSupabaseClient();
    if (client) {
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
          flushPendingSyncQueue(true).catch(() => {});
        }
      });
      unsubscribeAuth = () => data.subscription.unsubscribe();
    }

    return () => {
      appStateSub.remove();
      removeOnlineListener?.();
      unsubscribeAuth?.();
    };
  }, [cloudSyncEnabled, isOnboarded]);
}
