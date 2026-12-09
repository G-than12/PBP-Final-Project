import { useEffect, useRef } from "react";
import { AppState, AppStateStatus, Linking, Platform } from "react-native";
import { useRouter } from "expo-router";
import {
  getConfiguredSupabaseUrl,
  getSupabaseClient,
  isSupabaseConfigured,
} from "../lib/supabase";
import { getErrorMessage } from "../utils/errors";
import { useSimpanInStore, SYSTEM_COLLECTION } from "../store/useSimpanInStore";
import { showNeoToast } from "../store/useToastStore";
import {
  applyRecoverySessionFromUrl,
  deleteCollectionFromSupabase,
  deleteItemFromSupabase,
  getActiveSyncUserId,
  pushCollectionToSupabase,
  pushItemToSupabase,
  signOutSupabase,
  syncAllWithSupabase,
} from "./supabaseSync";
import {
  AUTO_PULL_COOLDOWN_MS,
  getEarliestNextRetryAt,
  getReadySyncMutations,
  parseAuthRecoveryUrl,
  parseSupabaseAuthRedirectUrl,
  resolveAuthWorkspaceAction,
  shouldAutoPullCloudSync,
} from "../utils/syncMerge";
import {
  cancelUnreviewedReminder,
  scheduleDeadlineNotification,
  scheduleUnreviewedReminder,
} from "../utils/notificationManager";
import { planUpcomingDeadlineReminders } from "../utils/reminderPlanner";
import { cacheThumbnailLocally } from "../utils/thumbnailCache";
import { isVolatileCdnImageUrl, shouldMirrorThumbnailUrl } from "../utils/thumbnailUrl";
import {
  deleteThumbnailFromSupabaseStorage,
  mirrorThumbnailToSupabaseStorage,
} from "./thumbnailStorage";

let activeFlushPromise: Promise<void> | null = null;
let activeFullSyncPromise: Promise<{
  collectionsCount: number;
  itemsCount: number;
}> | null = null;
let activeMirrorPromise: Promise<void> | null = null;
let activeReschedulePromise: Promise<number> | null = null;
let lastAutoPullAttemptAt: number | null = null;
let passwordRecoveryPending = false;
const MIRROR_RETRY_COOLDOWN_MS = 5 * 60 * 1000;
const recentMirrorAttempts = new Map<string, number>();

export function setPasswordRecoveryPending(pending: boolean): void {
  passwordRecoveryPending = pending;
}

export function isPasswordRecoveryPending(): boolean {
  if (passwordRecoveryPending) return true;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return parseAuthRecoveryUrl(window.location.href).isRecovery;
  }
  return false;
}

export function hasOAuthCallbackUrl(): boolean {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const parsed = parseSupabaseAuthRedirectUrl(window.location.href);
    return (
      !parsed.isRecovery &&
      Boolean(
        parsed.accessToken ||
          parsed.code ||
          parsed.error ||
          parsed.errorDescription
      )
    );
  }
  return false;
}

interface PersistApi {
  hasHydrated?: () => boolean;
  onFinishHydration?: (cb: () => void) => (() => void) | undefined;
}

async function waitForStoreHydration(): Promise<void> {
  const persistApi = (
    useSimpanInStore as typeof useSimpanInStore & { persist?: PersistApi }
  ).persist;
  if (!persistApi || typeof persistApi.hasHydrated !== "function") {
    return;
  }
  if (persistApi.hasHydrated()) {
    return;
  }
  await new Promise<void>((resolve) => {
    const unsub = persistApi.onFinishHydration?.(() => {
      unsub?.();
      resolve();
    });
  });
}

/**
 * Ensures local workspace ownership matches the active Supabase session:
 * clears leftover cloud data when unauthenticated and isolates distinct accounts/projects.
 */
export async function reconcileAuthWorkspaceSession(
  knownUser?: { id: string } | null
): Promise<void> {
  await waitForStoreHydration();
  const activeUserId =
    knownUser !== undefined ? knownUser?.id ?? null : await getActiveSyncUserId();
  const state = useSimpanInStore.getState();
  const action = resolveAuthWorkspaceAction({
    activeUserId,
    currentProjectUrl: getConfiguredSupabaseUrl(),
    storedOwnerUserId: state.cloudOwnerUserId,
    storedProjectUrl: state.cloudProjectUrl,
    cloudSyncEnabled: state.settings.cloudSyncEnabled,
    lastCloudSyncAt: state.settings.lastCloudSyncAt,
  });

  if (action.type === "clear_cloud_workspace") {
    state.clearLocalWorkspaceForSignOut();
  } else if (
    action.type === "bind_owner" ||
    action.type === "switch_owner_and_clear"
  ) {
    state.prepareWorkspaceForAuthenticatedUser(action.userId, action.projectUrl);
  }
}

/**
 * Signs out from Supabase and wipes synced account data from the local device workspace
 * so the unauthenticated state returns to a clean empty workspace without remote tombstones.
 */
export async function signOutAndClearLocalWorkspace(): Promise<void> {
  passwordRecoveryPending = false;
  try {
    await signOutSupabase();
  } finally {
    useSimpanInStore.getState().clearLocalWorkspaceForSignOut();
  }
}

function isAppForegroundActive(): boolean {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    if (document.visibilityState === "hidden") return false;
  }
  if (Platform.OS === "web" && typeof navigator !== "undefined") {
    if (navigator.onLine === false) return false;
  }
  return Platform.OS === "web" || AppState.currentState === "active";
}

/**
 * Schedules local OS deadline notifications on native for upcoming items
 * missing a local `reminderNotificationId` (for instance, synced onto a new device
 * or after re-enabling notifications in Settings).
 */
export async function rescheduleUpcomingDeadlineNotifications(options?: {
  force?: boolean;
  promptPermission?: boolean;
}): Promise<number> {
  if (Platform.OS === "web") return 0;
  if (activeReschedulePromise) return activeReschedulePromise;

  activeReschedulePromise = (async () => {
    const state = useSimpanInStore.getState();
    if (!state.settings.notificationsEnabled) return 0;

    const planned = planUpcomingDeadlineReminders(state.items, Date.now(), {
      force: options?.force,
    });
    if (planned.length === 0) return 0;

    const scheduledUpdates: Array<{
      id: string;
      reminderNotificationId: string | null;
    }> = [];

    for (const entry of planned) {
      const notifId = await scheduleDeadlineNotification({
        itemId: entry.itemId,
        title: entry.title,
        deadlineTimestamp: entry.deadlineTimestamp,
        reminderTimestamp: entry.reminderTimestamp,
        timing: entry.timing,
        enabled: true,
        promptPermission: Boolean(options?.promptPermission),
      });
      if (notifId) {
        scheduledUpdates.push({
          id: entry.itemId,
          reminderNotificationId: notifId,
        });
      }
    }

    if (scheduledUpdates.length > 0) {
      useSimpanInStore
        .getState()
        .setLocalReminderNotificationIds(scheduledUpdates);
    }
    return scheduledUpdates.length;
  })()
    .catch(() => 0)
    .finally(() => {
      activeReschedulePromise = null;
    });

  return activeReschedulePromise;
}

export async function warmAndMirrorItemThumbnails(): Promise<void> {
  if (activeMirrorPromise) return activeMirrorPromise;

  activeMirrorPromise = (async () => {
    const state = useSimpanInStore.getState();
    const items = state.items;
    if (items.length === 0) return;

    // 1. Always pre-cache external thumbnails locally on native so they survive offline & CDN expiry
    if (Platform.OS !== "web") {
      for (const item of items) {
        if (item.image) {
          await cacheThumbnailLocally(item.image).catch(() => {});
        }
      }
    }

    // 2. When Cloud Sync is enabled & user signed in, mirror volatile CDN thumbnails to Supabase Storage
    if (!isSupabaseConfigured || !state.settings.cloudSyncEnabled) return;
    const userId = await getActiveSyncUserId();
    if (!userId) return;

    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || "";
    const now = Date.now();
    const candidates = items
      .filter((item) => {
        if (!shouldMirrorThumbnailUrl(item.image, supabaseUrl)) return false;
        const key = `${item.id}::${item.image}`;
        const lastAttempt = recentMirrorAttempts.get(key) || 0;
        return now - lastAttempt >= MIRROR_RETRY_COOLDOWN_MS;
      })
      .sort((a, b) => {
        const aVol = isVolatileCdnImageUrl(a.image) ? 0 : 1;
        const bVol = isVolatileCdnImageUrl(b.image) ? 0 : 1;
        return aVol - bVol;
      });

    for (const item of candidates) {
      const latestState = useSimpanInStore.getState();
      if (
        !latestState.settings.cloudSyncEnabled ||
        latestState.cloudOwnerUserId !== userId
      ) {
        break;
      }
      const sourceUrl = item.image;
      if (!sourceUrl) continue;

      recentMirrorAttempts.set(`${item.id}::${sourceUrl}`, Date.now());
      const publicUrl = await mirrorThumbnailToSupabaseStorage(item.id, sourceUrl);
      if (!publicUrl) continue;

      const postMirrorState = useSimpanInStore.getState();
      if (postMirrorState.cloudOwnerUserId !== userId) break;
      const currentItem = postMirrorState.items.find((i) => i.id === item.id);
      if (currentItem && currentItem.image === sourceUrl) {
        useSimpanInStore.getState().updateLink(item.id, { image: publicUrl });
      }
    }
  })()
    .catch(() => {})
    .finally(() => {
      activeMirrorPromise = null;
    });

  return activeMirrorPromise;
}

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
    if (
      initialState.cloudOwnerUserId &&
      initialState.cloudOwnerUserId !== userId
    ) {
      return;
    }

    const now = Date.now();
    const targets = forceAll
      ? getReadySyncMutations(initialState.pendingSyncQueue, Number.MAX_SAFE_INTEGER)
      : getReadySyncMutations(initialState.pendingSyncQueue, now);

    // Cache entity Maps by array identity so flushing N mutations stays O(N) while observing mid-flight edits
    let cachedColsRef = initialState.collections;
    let cachedColMap = new Map(cachedColsRef.map((c) => [c.id, c]));
    let cachedDelColsRef = initialState.deletedCollections;
    let cachedDelColMap = new Map(cachedDelColsRef.map((t) => [t.id, t]));
    let cachedItemsRef = initialState.items;
    let cachedItemMap = new Map(cachedItemsRef.map((it) => [it.id, it]));
    let cachedDelItemsRef = initialState.deletedItems;
    let cachedDelItemMap = new Map(cachedDelItemsRef.map((t) => [t.id, t]));

    for (const mutation of targets) {
      const latestState = useSimpanInStore.getState();
      if (
        !latestState.settings.cloudSyncEnabled ||
        latestState.cloudOwnerUserId !== userId
      ) {
        break;
      }

      if (latestState.collections !== cachedColsRef) {
        cachedColsRef = latestState.collections;
        cachedColMap = new Map(cachedColsRef.map((c) => [c.id, c]));
      }
      if (latestState.deletedCollections !== cachedDelColsRef) {
        cachedDelColsRef = latestState.deletedCollections;
        cachedDelColMap = new Map(cachedDelColsRef.map((t) => [t.id, t]));
      }
      if (latestState.items !== cachedItemsRef) {
        cachedItemsRef = latestState.items;
        cachedItemMap = new Map(cachedItemsRef.map((it) => [it.id, it]));
      }
      if (latestState.deletedItems !== cachedDelItemsRef) {
        cachedDelItemsRef = latestState.deletedItems;
        cachedDelItemMap = new Map(cachedDelItemsRef.map((t) => [t.id, t]));
      }

      try {
        if (mutation.entityType === "collection") {
          if (mutation.operation === "upsert") {
            const col = cachedColMap.get(mutation.entityId);
            if (col) {
              await pushCollectionToSupabase(col, userId);
            } else {
              const tomb = cachedDelColMap.get(mutation.entityId);
              if (tomb) {
                await deleteCollectionFromSupabase(
                  mutation.entityId,
                  tomb.deletedAt,
                  userId
                );
              }
            }
          } else {
            const tomb = cachedDelColMap.get(mutation.entityId);
            await deleteCollectionFromSupabase(
              mutation.entityId,
              tomb?.deletedAt ?? mutation.timestamp,
              userId
            );
          }
        } else {
          if (mutation.operation === "upsert") {
            const item = cachedItemMap.get(mutation.entityId);
            if (item) {
              await pushItemToSupabase(item, userId);
            } else {
              const tomb = cachedDelItemMap.get(mutation.entityId);
              if (tomb) {
                await deleteItemFromSupabase(
                  mutation.entityId,
                  tomb.deletedAt,
                  userId
                );
              }
            }
          } else {
            const tomb = cachedDelItemMap.get(mutation.entityId);
            await deleteItemFromSupabase(
              mutation.entityId,
              tomb?.deletedAt ?? mutation.timestamp,
              userId
            );
            deleteThumbnailFromSupabaseStorage(mutation.entityId).catch(() => {});
          }
        }

        const postPushState = useSimpanInStore.getState();
        if (postPushState.cloudOwnerUserId !== userId) {
          break;
        }
        postPushState.recordQueueMutationResult(mutation.key, {
          status: "success",
          syncedTimestamp: mutation.timestamp,
        });
      } catch (err: unknown) {
        const postErrState = useSimpanInStore.getState();
        if (postErrState.cloudOwnerUserId !== userId) {
          break;
        }
        postErrState.recordQueueMutationResult(mutation.key, {
          status: "failed",
          attemptTimestamp: mutation.timestamp,
          failedAt: Date.now(),
          errorMessage: getErrorMessage(err, "Gagal menyinkronkan ke cloud."),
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
    lastAutoPullAttemptAt = syncStartedAt;
    const activeUserId = await getActiveSyncUserId();
    if (!activeUserId) {
      throw new Error("Silakan masuk ke akun Supabase terlebih dahulu.");
    }
    useSimpanInStore
      .getState()
      .prepareWorkspaceForAuthenticatedUser(
        activeUserId,
        getConfiguredSupabaseUrl()
      );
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

    const postSyncState = useSimpanInStore.getState();
    const currentSessionUserId = await getActiveSyncUserId();
    if (
      postSyncState.cloudOwnerUserId !== activeUserId ||
      currentSessionUserId !== activeUserId
    ) {
      return {
        collectionsCount: postSyncState.collections.length,
        itemsCount: postSyncState.items.length,
      };
    }

    const syncedAt = Date.now();
    postSyncState.applyCloudSyncResult({
      collections: merged.collections,
      items: merged.items,
      deletedCollections: merged.deletedCollections,
      deletedItems: merged.deletedItems,
      remoteSettings: merged.remoteSettings,
      expectedUserId: activeUserId,
      syncStartedAt,
      syncedAt,
    });

    const latest = useSimpanInStore.getState();
    if (latest.cloudOwnerUserId === activeUserId && latest.settings.cloudSyncEnabled) {
      warmAndMirrorItemThumbnails().catch(() => {});
      rescheduleUpcomingDeadlineNotifications({ promptPermission: false }).catch(
        () => {}
      );
    }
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
 * Triggers a bidirectional cloud pull/sync automatically when the app is active,
 * signed in, cloud sync is enabled, and the cooldown interval has elapsed.
 */
export async function maybeAutoPullCloudSync(options?: {
  force?: boolean;
}): Promise<boolean> {
  if (activeFullSyncPromise) {
    return false;
  }

  const state = useSimpanInStore.getState();
  const now = Date.now();
  const allowed = shouldAutoPullCloudSync({
    isConfigured: isSupabaseConfigured,
    isOnboarded: state.isOnboarded,
    cloudSyncEnabled: state.settings.cloudSyncEnabled,
    isAppActive: isAppForegroundActive(),
    now,
    lastCloudSyncAt: state.settings.lastCloudSyncAt ?? null,
    lastAutoPullAttemptAt,
    cooldownMs: AUTO_PULL_COOLDOWN_MS,
    force: options?.force,
  });

  if (!allowed) {
    return false;
  }

  const userId = await getActiveSyncUserId();
  if (!userId) {
    return false;
  }

  lastAutoPullAttemptAt = Date.now();
  await flushPendingSyncQueue(true).catch(() => {});
  await runFullCloudSync();
  return true;
}

/**
 * Mounts inside RootLayout to process the offline retry queue automatically
 * whenever new mutations arrive, backoff elapses, app resumes, auth refreshes, or web regains connectivity.
 */
export function useCloudSyncLifecycle(): void {
  const router = useRouter();
  const cloudSyncEnabled = useSimpanInStore(
    (state) => state.settings.cloudSyncEnabled
  );
  const notificationsEnabled = useSimpanInStore(
    (state) => state.settings.notificationsEnabled
  );
  const isOnboarded = useSimpanInStore((state) => state.isOnboarded);
  const pendingSyncQueue = useSimpanInStore((state) => state.pendingSyncQueue);
  const items = useSimpanInStore((state) => state.items);
  const lastUnreviewedCountRef = useRef<number | null>(null);

  // Reconcile local workspace ownership on startup, auth state changes, and recovery links
  useEffect(() => {
    void reconcileAuthWorkspaceSession();

    const handleIncomingUrl = (url: string | null | undefined) => {
      if (!url) return;
      const parsed = parseAuthRecoveryUrl(url);
      if (!parsed.isRecovery) return;
      applyRecoverySessionFromUrl(url)
        .then((isRecovery) => {
          if (isRecovery) {
            passwordRecoveryPending = true;
            router.replace("/auth?recovery=1");
          }
        })
        .catch((err) => {
          passwordRecoveryPending = false;
          showNeoToast({
            message: getErrorMessage(
              err,
              "Tautan pemulihan tidak valid atau sudah kedaluwarsa"
            ),
            tone: "danger",
            durationMs: 3600,
          });
        });
    };

    if (Platform.OS !== "web") {
      Linking.getInitialURL()
        .then(handleIncomingUrl)
        .catch(() => {});
    }
    const linkingSub =
      Platform.OS !== "web"
        ? Linking.addEventListener("url", (event) => handleIncomingUrl(event.url))
        : null;

    let unsubscribeAuth: (() => void) | null = null;
    const client = getSupabaseClient();
    if (client) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          passwordRecoveryPending = true;
          router.replace("/auth?recovery=1");
          return;
        }
        if (event === "SIGNED_OUT") {
          passwordRecoveryPending = false;
          useSimpanInStore.getState().clearLocalWorkspaceForSignOut();
          return;
        }
        if (
          event === "INITIAL_SESSION" ||
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED" ||
          event === "USER_UPDATED"
        ) {
          void reconcileAuthWorkspaceSession(session?.user ?? null);
        }
      });
      unsubscribeAuth = () => data.subscription.unsubscribe();
    }

    const appStateAuthSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void reconcileAuthWorkspaceSession();
      }
    });

    return () => {
      linkingSub?.remove();
      unsubscribeAuth?.();
      appStateAuthSub.remove();
    };
  }, [router]);

  useEffect(() => {
    if (!isOnboarded || items.length === 0) return;
    const timer = setTimeout(() => {
      warmAndMirrorItemThumbnails().catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [isOnboarded, cloudSyncEnabled, items]);

  useEffect(() => {
    if (Platform.OS === "web" || !isOnboarded) return;
    if (!notificationsEnabled) {
      if (lastUnreviewedCountRef.current !== 0) {
        lastUnreviewedCountRef.current = 0;
        cancelUnreviewedReminder().catch(() => {});
      }
      return;
    }

    const unreviewedCount = items.filter((i) => !i.isReviewed).length;
    const timer = setTimeout(() => {
      rescheduleUpcomingDeadlineNotifications({ promptPermission: false }).catch(
        () => {}
      );
      if (lastUnreviewedCountRef.current !== unreviewedCount) {
        lastUnreviewedCountRef.current = unreviewedCount;
        scheduleUnreviewedReminder(unreviewedCount, {
          enabled: true,
          promptPermission: false,
        }).catch(() => {});
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [isOnboarded, notificationsEnabled, items]);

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

    const triggerActiveSync = (forcePull = false) => {
      flushPendingSyncQueue(true).catch(() => {});
      maybeAutoPullCloudSync({ force: forcePull }).catch(() => {});
    };

    const initialTimer = setTimeout(() => {
      if (isAppForegroundActive()) {
        triggerActiveSync(false);
      }
    }, 1000);

    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === "active") {
        triggerActiveSync(false);
      }
    };

    const appStateSub = AppState.addEventListener("change", handleAppState);

    const periodicPullTimer = setInterval(() => {
      if (isAppForegroundActive()) {
        flushPendingSyncQueue(false).catch(() => {});
        maybeAutoPullCloudSync().catch(() => {});
      }
    }, AUTO_PULL_COOLDOWN_MS);

    let removeOnlineListener: (() => void) | null = null;
    let removeVisibilityListener: (() => void) | null = null;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const handleOnline = () => {
        triggerActiveSync(true);
      };
      window.addEventListener("online", handleOnline);
      removeOnlineListener = () => window.removeEventListener("online", handleOnline);

      if (typeof document !== "undefined") {
        const handleVisibility = () => {
          if (document.visibilityState === "visible") {
            triggerActiveSync(false);
          }
        };
        document.addEventListener("visibilitychange", handleVisibility);
        removeVisibilityListener = () =>
          document.removeEventListener("visibilitychange", handleVisibility);
      }
    }

    let unsubscribeAuth: (() => void) | null = null;
    const client = getSupabaseClient();
    if (client) {
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
          triggerActiveSync(false);
        }
      });
      unsubscribeAuth = () => data.subscription.unsubscribe();
    }

    return () => {
      clearTimeout(initialTimer);
      clearInterval(periodicPullTimer);
      appStateSub.remove();
      removeOnlineListener?.();
      removeVisibilityListener?.();
      unsubscribeAuth?.();
    };
  }, [cloudSyncEnabled, isOnboarded]);
}
