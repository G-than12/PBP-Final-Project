import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { syncNotificationEnabledState } from "../utils/notificationManager";
import {
  STORE_PERSIST_VERSION,
  migrateSimpanInStoreState,
  partializeSimpanInStoreState,
  rehydrateSimpanInStoreState,
  ssrSafeStoreStorage,
} from "./storePersistence";
import { createCollectionsSlice } from "./slices/collectionsSlice";
import { createItemsSlice } from "./slices/itemsSlice";
import { createSettingsSlice } from "./slices/settingsSlice";
import { createSyncWorkspaceSlice } from "./slices/syncWorkspaceSlice";
import {
  DEFAULT_APP_SETTINGS,
  ImportDatabaseResult,
  SimpanInStoreState,
  SYSTEM_COLLECTION,
} from "./slices/types";

export { SYSTEM_COLLECTION };
export type { ImportDatabaseResult, SimpanInStoreState };

export const useSimpanInStore = create<SimpanInStoreState>()(
  persist(
    (set, get, api) => ({
      ...createSettingsSlice(set, get, api),
      ...createCollectionsSlice(set, get, api),
      ...createItemsSlice(set, get, api),
      ...createSyncWorkspaceSlice(set, get, api),
    }),
    {
      name: "simpanin_app_store_v2",
      version: STORE_PERSIST_VERSION,
      storage: createJSONStorage(() => ssrSafeStoreStorage),
      partialize: partializeSimpanInStoreState,
      migrate: (persistedState, version) =>
        migrateSimpanInStoreState(
          persistedState,
          version,
          SYSTEM_COLLECTION,
          DEFAULT_APP_SETTINGS
        ),
      onRehydrateStorage: () => (state) => {
        if (state) {
          syncNotificationEnabledState(
            Boolean(state.settings?.notificationsEnabled)
          );
        }
        rehydrateSimpanInStoreState(state, SYSTEM_COLLECTION);
      },
    }
  )
);
